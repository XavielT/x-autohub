import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FinanceTargetService } from '../../../../../shared/services/finance-target.service';
import { ToastService } from '../../../../../shared/services/toast.service';
import { BusinessDocument } from '../../../../../shared/models/business-document.model';
import {
  BusinessExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  FinanceTargetKey,
  FinanceTargets,
} from '../../../../../shared/models/business-expense.model';
import { todayIso } from '../../../../../shared/utils/document-totals';
import { periodRange, summarize } from '../../../../../shared/utils/finance-summary';
import { StoreSale } from '../../../../../shared/utils/store-income';
import { GoodsCost } from '../../../../../shared/utils/cost-of-goods';
import { BudgetState, budgetState, targetProgress, targetsFromInputs, validateTargetInputs } from '../../../../../shared/utils/finance-targets';

interface BudgetRow {
  category: ExpenseCategory;
  label: string;
  actual: number;
  target: number;
  percent: number;
  remaining: number;
  over: number;
  state: BudgetState;
}

/**
 * Las metas del mes dentro de `/admin/finanzas`: cuánto se quiere cobrar y cuánto se quiere gastar como máximo en cada categoría.
 * Siempre es el **mes en curso**, aunque la pantalla esté mirando otro período. Una categoría sin presupuesto no sale; una meta
 * vacía en el formulario quita la meta.
 */
@Component({
  selector: 'app-finance-targets',
  imports: [DecimalPipe],
  templateUrl: './finance-targets.html',
  styleUrl: './finance-targets.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinanceTargetsPanel implements OnInit {
  private readonly api = inject(FinanceTargetService);
  private readonly toast = inject(ToastService);

  readonly documents = input.required<readonly BusinessDocument[]>();
  /** Las ventas de la tienda que Finanzas está sumando a lo cobrado (vacío si se apagó o no hay). */
  readonly store = input<readonly StoreSale[]>([]);
  /** El costo de lo vendido, si Finanzas mide la utilidad así (las compras de inventario no cuentan como gasto del presupuesto). */
  readonly goods = input<GoodsCost | null>(null);
  readonly expenses = input.required<readonly BusinessExpense[]>();

  readonly categories = EXPENSE_CATEGORIES;
  readonly categoryLabels = EXPENSE_CATEGORY_LABELS;
  readonly today = todayIso();

  readonly targets = signal<FinanceTargets>({});
  readonly isLoading = signal(true);
  /** Lo que se está escribiendo (texto por clave), o `null` si el formulario está cerrado. */
  readonly editing = signal<Partial<Record<FinanceTargetKey, string>> | null>(null);
  readonly isSaving = signal(false);

  private readonly month = computed(() => summarize(this.documents(), this.expenses(), periodRange('mes', this.today), this.store(), this.goods()));

  readonly income = computed(() => {
    const target = this.targets().income;
    return target ? targetProgress(this.month().collected, target) : null;
  });

  readonly budgets = computed<BudgetRow[]>(() => {
    const spent = new Map(this.month().expensesByCategory.map((c) => [c.category, c.amount]));
    return EXPENSE_CATEGORIES.flatMap((category) => {
      const target = this.targets()[category];
      if (!target) return [];
      const progress = targetProgress(spent.get(category) ?? 0, target);
      return [{ category, label: EXPENSE_CATEGORY_LABELS[category], ...progress, state: budgetState(progress) }];
    });
  });

  readonly hasTargets = computed(() => this.income() !== null || this.budgets().length > 0);

  ngOnInit(): void {
    this.api.list().subscribe({
      next: (targets) => {
        this.targets.set(targets);
        this.isLoading.set(false);
      },
      error: (error: Error) => {
        this.isLoading.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  edit(): void {
    const inputs: Partial<Record<FinanceTargetKey, string>> = {};
    for (const [key, value] of Object.entries(this.targets()) as [FinanceTargetKey, number][]) inputs[key] = String(value);
    this.editing.set(inputs);
  }

  cancel(): void {
    this.editing.set(null);
  }

  valueOf(key: FinanceTargetKey): string {
    return this.editing()?.[key] ?? '';
  }

  setValue(key: FinanceTargetKey, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.editing.update((e) => (e ? { ...e, [key]: value } : e));
  }

  save(): void {
    const inputs = this.editing();
    if (!inputs || this.isSaving()) return;

    const invalid = validateTargetInputs(inputs);
    if (invalid) {
      this.toast.show(invalid, 'error');
      return;
    }

    this.isSaving.set(true);
    this.api.saveAll(targetsFromInputs(inputs)).subscribe({
      next: (saved) => {
        this.isSaving.set(false);
        this.editing.set(null);
        this.targets.set(saved);
        this.toast.show('Metas guardadas.');
      },
      error: (error: Error) => {
        this.isSaving.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }
}
