import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { catchError, forkJoin, map, of } from 'rxjs';
import { BusinessExpenseService } from '../../../../../shared/services/business-expense.service';
import { RecurringExpenseService } from '../../../../../shared/services/recurring-expense.service';
import { ToastService } from '../../../../../shared/services/toast.service';
import { PAYMENT_METHOD_LABELS, PaymentMethod } from '../../../../../shared/models/business-document.model';
import {
  BusinessExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  RecurringDraft,
  RecurringExpense,
} from '../../../../../shared/models/business-expense.model';
import { PAYMENT_METHODS } from '../../../../../shared/utils/document-payments';
import { todayIso } from '../../../../../shared/utils/document-totals';
import { expenseFromRecurring, pendingRecurring, validateRecurringDraft } from '../../../../../shared/utils/recurring-expenses';

const blank = (): RecurringDraft => ({
  id: null,
  name: '',
  amount: 0,
  category: 'alquiler',
  vendor: '',
  method: 'transferencia',
  dayOfMonth: 1,
  isActive: true,
});

const toDraft = (r: RecurringExpense): RecurringDraft => ({
  id: r.id,
  name: r.name,
  amount: r.amount,
  category: r.category,
  vendor: r.vendor,
  method: r.method,
  dayOfMonth: r.dayOfMonth,
  isActive: r.isActive,
});

/**
 * Los gastos fijos de cada mes (alquiler, internet, nómina…) dentro de `/admin/finanzas`. Se define la plantilla una vez y, cuando
 * toca, "Generar" anota el gasto del mes. Nada se genera solo: el panel avisa cuántos faltan y una persona lo pide.
 */
@Component({
  selector: 'app-fixed-expenses',
  imports: [DecimalPipe],
  templateUrl: './fixed-expenses.html',
  styleUrl: './fixed-expenses.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FixedExpenses implements OnInit {
  private readonly recurringApi = inject(RecurringExpenseService);
  private readonly expensesApi = inject(BusinessExpenseService);
  private readonly toast = inject(ToastService);

  /** Los gastos ya anotados: de ahí se sabe qué plantillas ya generaron su gasto de este mes. */
  readonly expenses = input.required<readonly BusinessExpense[]>();
  /** Avisa que se anotaron gastos nuevos, para que la pantalla vuelva a pedirlos. */
  readonly generated = output<void>();

  readonly categories = EXPENSE_CATEGORIES;
  readonly categoryLabels = EXPENSE_CATEGORY_LABELS;
  readonly methods = PAYMENT_METHODS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;

  readonly today = todayIso();
  readonly templates = signal<RecurringExpense[]>([]);
  readonly isLoading = signal(true);
  readonly draft = signal<RecurringDraft | null>(null);
  readonly isSaving = signal(false);
  readonly isGenerating = signal(false);
  readonly confirmingDeleteId = signal<string | null>(null);

  readonly pending = computed(() => pendingRecurring(this.templates(), this.expenses(), this.today));
  readonly pendingNames = computed(() => this.pending().map((t) => t.name).join(', '));
  readonly pendingTotal = computed(() => this.pending().reduce((sum, t) => sum + t.amount, 0));

  ngOnInit(): void {
    this.recurringApi.list().subscribe({
      next: (list) => {
        this.templates.set(list);
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        this.isLoading.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  /** ¿Ya salió el gasto de este mes de esa plantilla? */
  isDone(template: RecurringExpense): boolean {
    return !this.pending().some((t) => t.id === template.id) && template.isActive && this.expenses().some((e) => e.recurringId === template.id && e.date.slice(0, 7) === this.today.slice(0, 7));
  }

  /** Anota el gasto de este mes de cada plantilla que falta. Uno que falle no frena a los demás. */
  generate(): void {
    const toDo = this.pending();
    if (toDo.length === 0 || this.isGenerating()) return;

    this.isGenerating.set(true);
    forkJoin(
      toDo.map((t) =>
        this.expensesApi.save(expenseFromRecurring(t, this.today)).pipe(
          map(() => true),
          catchError(() => of(false)),
        ),
      ),
    ).subscribe((results) => {
      this.isGenerating.set(false);
      const ok = results.filter(Boolean).length;
      const failed = results.length - ok;
      this.toast.show(
        failed === 0
          ? `Se anotaron ${ok} ${ok === 1 ? 'gasto fijo' : 'gastos fijos'}.`
          : `Se anotaron ${ok}; ${failed} no se pudo anotar (quizá ya estaba). Revisa la lista de gastos.`,
        failed === 0 ? 'success' : 'error',
      );
      this.generated.emit();
    });
  }

  newTemplate(): void {
    this.draft.set(blank());
  }

  edit(template: RecurringExpense): void {
    this.draft.set(toDraft(template));
  }

  cancel(): void {
    this.draft.set(null);
  }

  setText(field: 'name' | 'vendor', event: Event): void {
    this.patch({ [field]: (event.target as HTMLInputElement).value });
  }

  setNumber(field: 'amount' | 'dayOfMonth', event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim();
    this.patch({ [field]: raw === '' ? 0 : Number(raw) });
  }

  setCategory(event: Event): void {
    this.patch({ category: (event.target as HTMLSelectElement).value as ExpenseCategory });
  }

  setMethod(event: Event): void {
    this.patch({ method: (event.target as HTMLSelectElement).value as PaymentMethod });
  }

  setActive(event: Event): void {
    this.patch({ isActive: (event.target as HTMLInputElement).checked });
  }

  private patch(change: Partial<RecurringDraft>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
  }

  save(): void {
    const draft = this.draft();
    if (!draft || this.isSaving()) return;

    const invalid = validateRecurringDraft(draft);
    if (invalid) {
      this.toast.show(invalid, 'error');
      return;
    }

    this.isSaving.set(true);
    this.recurringApi.save(draft).subscribe({
      next: (saved) => {
        this.isSaving.set(false);
        this.draft.set(null);
        this.templates.update((list) => [...list.filter((t) => t.id !== saved.id), saved].sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'es')));
        this.toast.show('Gasto fijo guardado.');
      },
      error: (error: Error) => {
        this.isSaving.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  /** El primer toque pide confirmar; el segundo borra la plantilla (los gastos que ya salieron se quedan). */
  remove(template: RecurringExpense): void {
    if (this.confirmingDeleteId() !== template.id) {
      this.confirmingDeleteId.set(template.id);
      return;
    }

    this.recurringApi.delete(template).subscribe({
      next: () => {
        this.confirmingDeleteId.set(null);
        this.templates.update((list) => list.filter((t) => t.id !== template.id));
        this.toast.show('Gasto fijo borrado. Los gastos que ya salieron de él se quedan.');
      },
      error: (error: Error) => {
        this.confirmingDeleteId.set(null);
        this.toast.show(error.message, 'error');
      },
    });
  }
}
