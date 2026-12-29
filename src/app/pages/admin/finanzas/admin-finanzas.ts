import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { BusinessDocumentService } from '../../../../shared/services/business-document.service';
import { BusinessExpenseService } from '../../../../shared/services/business-expense.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { BusinessDocument, PAYMENT_METHOD_LABELS, PaymentMethod } from '../../../../shared/models/business-document.model';
import {
  BusinessExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  ExpenseDraft,
} from '../../../../shared/models/business-expense.model';
import { newPaymentId, PAYMENT_METHODS } from '../../../../shared/utils/document-payments';
import { round2, todayIso } from '../../../../shared/utils/document-totals';
import { overdueDays } from '../../../../shared/utils/document-overdue';
import { validateExpenseDraft } from '../../../../shared/utils/expense-rules';
import {
  PERIODS,
  PERIOD_LABELS,
  PeriodId,
  agingBuckets,
  balanceOf,
  inRange,
  openInvoices,
  periodRange,
  summarize,
} from '../../../../shared/utils/finance-summary';

const blankExpense = (): ExpenseDraft => ({
  id: null,
  date: todayIso(),
  amount: 0,
  category: 'repuestos',
  vendor: '',
  method: 'efectivo',
  note: '',
});

const toDraft = (e: BusinessExpense): ExpenseDraft => ({
  id: e.id,
  date: e.date,
  amount: e.amount,
  category: e.category,
  vendor: e.vendor,
  method: e.method,
  note: e.note,
});

/**
 * Las finanzas del negocio (`/admin/finanzas`): lo cobrado, lo gastado y la utilidad de un período, lo que falta por cobrar
 * (con su antigüedad) y los gastos.
 *
 * Es una vista de **caja**: lo cobrado cuenta el día de cada abono y lo gastado el día del gasto (`finance-summary.ts`). Nada
 * se guarda aquí salvo los gastos y los abonos; los totales se calculan al abrir. "Marcar pagada" registra un abono por el
 * saldo completo y la factura pasa a Pagada; se puede deshacer quitando ese abono en Documentos.
 */
@Component({
  selector: 'app-admin-finanzas',
  imports: [DatePipe, DecimalPipe, RouterLink, Skeleton],
  templateUrl: './admin-finanzas.html',
  styleUrl: './admin-finanzas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminFinanzas implements OnInit {
  private readonly documentsApi = inject(BusinessDocumentService);
  private readonly expensesApi = inject(BusinessExpenseService);
  private readonly toast = inject(ToastService);

  readonly periods = PERIODS;
  readonly periodLabels = PERIOD_LABELS;
  readonly categories = EXPENSE_CATEGORIES;
  readonly categoryLabels = EXPENSE_CATEGORY_LABELS;
  readonly methods = PAYMENT_METHODS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;

  readonly documents = signal<BusinessDocument[]>([]);
  readonly expenses = signal<BusinessExpense[]>([]);
  readonly isLoading = signal(true);
  readonly loadFailed = signal(false);

  readonly period = signal<PeriodId>('mes');
  /** Hoy, fijo mientras la pantalla está abierta (así los tramos de atraso no cambian a medianoche con la lista a medias). */
  readonly today = todayIso();

  readonly range = computed(() => periodRange(this.period(), this.today));
  readonly summary = computed(() => summarize(this.documents(), this.expenses(), this.range()));

  /** Lo que falta por cobrar **hoy** (no depende del período). */
  readonly open = computed(() => openInvoices(this.documents(), this.today));
  readonly receivable = computed(() => round2(this.open().reduce((sum, d) => sum + balanceOf(d), 0)));
  readonly aging = computed(() => agingBuckets(this.documents(), this.today));
  readonly overdueTotal = computed(() =>
    round2(this.open().filter((d) => overdueDays(d, this.today) > 0).reduce((sum, d) => sum + balanceOf(d), 0)),
  );

  /** Los gastos del período, del más reciente al más viejo. */
  readonly periodExpenses = computed(() => this.expenses().filter((e) => inRange(e.date, this.range())));

  /** La barra de cada categoría: su parte del gasto total. */
  readonly categoryShare = computed(() => {
    const total = this.summary().expenses;
    return this.summary().expensesByCategory.map((c) => ({ ...c, percent: total > 0 ? Math.round((c.amount / total) * 100) : 0 }));
  });

  // --- Cobrar ---
  /** Con qué se cobra cada factura al marcarla pagada (por defecto, transferencia). */
  readonly settleMethod = signal<Record<string, PaymentMethod>>({});
  /** La factura cuyo "Marcar pagada" espera el segundo toque. */
  readonly confirmingSettleId = signal<string | null>(null);
  readonly settlingId = signal<string | null>(null);

  // --- Gastos ---
  readonly draft = signal<ExpenseDraft | null>(null);
  readonly isSaving = signal(false);
  readonly confirmingDeleteId = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    forkJoin({ documents: this.documentsApi.list(), expenses: this.expensesApi.list() }).subscribe({
      next: ({ documents, expenses }) => {
        this.documents.set(documents);
        this.expenses.set(expenses);
        this.loadFailed.set(false);
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        this.isLoading.set(false);
        this.loadFailed.set(true);
        this.toast.show(error.message, 'error');
      },
    });
  }

  retry(): void {
    this.isLoading.set(true);
    this.load();
  }

  setPeriod(period: PeriodId): void {
    this.period.set(period);
  }

  // --- Cuentas por cobrar ---

  balance(doc: BusinessDocument): number {
    return balanceOf(doc);
  }

  daysLate(doc: BusinessDocument): number {
    return overdueDays(doc, this.today);
  }

  methodFor(doc: BusinessDocument): PaymentMethod {
    return this.settleMethod()[doc.id] ?? 'transferencia';
  }

  setSettleMethod(doc: BusinessDocument, event: Event): void {
    const method = (event.target as HTMLSelectElement).value as PaymentMethod;
    this.settleMethod.update((m) => ({ ...m, [doc.id]: method }));
    this.confirmingSettleId.set(null);
  }

  /** El primer toque pide confirmar; el segundo registra un abono por todo el saldo, de hoy. */
  settle(doc: BusinessDocument): void {
    if (this.settlingId() !== null) return;
    if (this.confirmingSettleId() !== doc.id) {
      this.confirmingSettleId.set(doc.id);
      return;
    }

    this.settlingId.set(doc.id);
    const payment = {
      id: newPaymentId(),
      date: this.today,
      amount: balanceOf(doc),
      method: this.methodFor(doc),
      note: '',
    };
    this.documentsApi.addPayment(doc, payment).subscribe({
      next: (saved) => {
        this.settlingId.set(null);
        this.confirmingSettleId.set(null);
        this.documents.update((list) => list.map((d) => (d.id === saved.id ? saved : d)));
        this.toast.show(`${saved.code} quedó pagada.`);
      },
      error: (error: Error) => {
        this.settlingId.set(null);
        this.confirmingSettleId.set(null);
        this.toast.show(error.message, 'error');
      },
    });
  }

  // --- Gastos ---

  newExpense(): void {
    this.draft.set(blankExpense());
  }

  edit(expense: BusinessExpense): void {
    this.draft.set(toDraft(expense));
  }

  cancel(): void {
    this.draft.set(null);
  }

  setText(field: 'date' | 'vendor' | 'note', event: Event): void {
    this.patch({ [field]: (event.target as HTMLInputElement | HTMLTextAreaElement).value });
  }

  setAmount(event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim();
    this.patch({ amount: raw === '' ? 0 : Number(raw) });
  }

  setCategory(event: Event): void {
    this.patch({ category: (event.target as HTMLSelectElement).value as ExpenseCategory });
  }

  setMethod(event: Event): void {
    this.patch({ method: (event.target as HTMLSelectElement).value as PaymentMethod });
  }

  private patch(change: Partial<ExpenseDraft>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
  }

  save(): void {
    const draft = this.draft();
    if (!draft || this.isSaving()) return;

    const invalid = validateExpenseDraft(draft);
    if (invalid) {
      this.toast.show(invalid, 'error');
      return;
    }

    this.isSaving.set(true);
    this.expensesApi.save(draft).subscribe({
      next: (saved) => {
        this.isSaving.set(false);
        this.draft.set(null);
        this.expenses.update((list) =>
          [...list.filter((e) => e.id !== saved.id), saved].sort((a, b) => b.date.localeCompare(a.date) || +b.createdAt - +a.createdAt),
        );
        // Un gasto fuera del período que se está viendo no se vería: se avisa en vez de dejar creer que no se guardó.
        this.toast.show(
          inRange(saved.date, this.range()) ? 'Gasto guardado.' : 'Gasto guardado. Cae fuera del período que estás viendo.',
        );
      },
      error: (error: Error) => {
        this.isSaving.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  /** El primer toque pide confirmar; el segundo borra. */
  remove(expense: BusinessExpense): void {
    if (this.confirmingDeleteId() !== expense.id) {
      this.confirmingDeleteId.set(expense.id);
      return;
    }

    this.expensesApi.delete(expense).subscribe({
      next: () => {
        this.confirmingDeleteId.set(null);
        this.expenses.update((list) => list.filter((e) => e.id !== expense.id));
        this.toast.show('Gasto borrado.');
      },
      error: (error: Error) => {
        this.confirmingDeleteId.set(null);
        this.toast.show(error.message, 'error');
      },
    });
  }
}
