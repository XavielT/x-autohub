import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { FixedExpenses } from './fijos/fixed-expenses';
import { FinanceTargetsPanel } from './metas/finance-targets';
import { BusinessDocumentService } from '../../../../shared/services/business-document.service';
import { BusinessExpenseService } from '../../../../shared/services/business-expense.service';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { Purchase } from '../../../../shared/models/purchase.model';
import { moneySnapshot } from '../../../../shared/utils/money-snapshot';
import { ToastService } from '../../../../shared/services/toast.service';
import { SiteSettingsService } from '../../../../shared/services/site-settings.service';
import { BusinessDocument, PAYMENT_METHOD_LABELS, PaymentMethod } from '../../../../shared/models/business-document.model';
import {
  BusinessExpense,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  ExpenseDraft,
} from '../../../../shared/models/business-expense.model';
import { newPaymentId, PAYMENT_METHODS, paymentAmountProblem, paymentDateProblem } from '../../../../shared/utils/document-payments';
import { round2, todayIso } from '../../../../shared/utils/document-totals';
import { overdueDays } from '../../../../shared/utils/document-overdue';
import { validateExpenseDraft } from '../../../../shared/utils/expense-rules';
import { AdminService } from '../../../../shared/services/admin.service';
import { AdminOrderModel } from '../../../../shared/models/admin-order.model';
import { AuditList } from '../../../../shared/ui/audit-list/audit-list';
import { FinanceAuditService } from '../../../../shared/services/finance-audit.service';
import { FinanceAuditEntry } from '../../../../shared/models/finance-audit.model';
import { storeSales } from '../../../../shared/utils/store-income';
import { goodsCost } from '../../../../shared/utils/cost-of-goods';
import { buildFinancePdf, financeCsv, movements } from '../../../../shared/utils/finance-export';
import { overdueReminderLink } from '../../../../shared/utils/document-whatsapp';
import {
  PERIODS,
  PERIOD_LABELS,
  PeriodId,
  agingBuckets,
  balanceOf,
  inRange,
  monthlyTrend,
  openInvoices,
  percentChange,
  periodRange,
  previousRange,
  quotesToInvoice,
  summarize,
} from '../../../../shared/utils/finance-summary';

const STORE_KEY = 'x-autohub.financeIncludeStore';

const GOODS_KEY = 'x-autohub.financeUseGoodsCost';

function readUseGoods(): boolean {
  try {
    return localStorage.getItem(GOODS_KEY) === '1';
  } catch {
    return false;
  }
}

function readIncludeStore(): boolean {
  try {
    return localStorage.getItem(STORE_KEY) !== '0';
  } catch {
    return true;
  }
}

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
  imports: [DatePipe, DecimalPipe, RouterLink, Skeleton, FixedExpenses, FinanceTargetsPanel, AuditList],
  templateUrl: './admin-finanzas.html',
  styleUrl: './admin-finanzas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminFinanzas implements OnInit {
  private readonly documentsApi = inject(BusinessDocumentService);
  private readonly expensesApi = inject(BusinessExpenseService);
  private readonly purchasesApi = inject(PurchaseService);
  private readonly adminApi = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly auditApi = inject(FinanceAuditService);
  private readonly settings = inject(SiteSettingsService);

  readonly periods = PERIODS;
  readonly periodLabels = PERIOD_LABELS;
  readonly categories = EXPENSE_CATEGORIES;
  readonly categoryLabels = EXPENSE_CATEGORY_LABELS;
  readonly methods = PAYMENT_METHODS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;

  readonly documents = signal<BusinessDocument[]>([]);
  /** Los pedidos de la tienda: un extra. Si no cargan, Finanzas se ve igual que antes (solo taller). */
  private readonly orders = signal<AdminOrderModel[]>([]);
  /** ¿Se suman las ventas de la tienda a lo cobrado? Se recuerda en este navegador; por defecto sí. */
  readonly includeStore = signal(readIncludeStore());
  /** Las ventas de la tienda que cuentan hoy (vacío si se apagó la opción). */
  readonly storeEntries = computed(() => (this.includeStore() ? storeSales(this.orders()) : []));
  readonly hasStoreSales = computed(() => this.orders().length > 0 && storeSales(this.orders()).length > 0);

  /** ¿Se mide la utilidad con el costo de la mercancía vendida en vez de las compras de inventario? Se recuerda; por defecto no. */
  readonly useGoods = signal(readUseGoods());
  /** El costo de lo vendido y las compras de inventario que cubre; `null` si se apagó la opción. */
  readonly goodsEntry = computed(() => (this.useGoods() ? goodsCost(this.orders(), this.purchases()) : null));
  /** ¿Hay algo que medir así? (ventas de la tienda pagadas o compras de inventario pagadas). */
  readonly hasGoods = computed(() => {
    const g = goodsCost(this.orders(), this.purchases());
    return g.sales.length > 0 || g.excludeExpenseIds.size > 0;
  });

  /** El registro de cambios en el dinero (lo último que se hizo con facturas y gastos). Se carga al abrirlo. */
  readonly historyOpen = signal(false);
  readonly history = signal<FinanceAuditEntry[]>([]);
  readonly historyState = signal<'idle' | 'loading' | 'error'>('idle');

  toggleHistory(): void {
    const open = !this.historyOpen();
    this.historyOpen.set(open);
    if (!open) return;
    this.historyState.set('loading');
    this.auditApi.list({ limit: 60 }).subscribe({
      next: (list) => {
        this.history.set(list);
        this.historyState.set('idle');
      },
      error: () => this.historyState.set('error'),
    });
  }

  setUseGoods(event: Event): void {
    const on = (event.target as HTMLInputElement).checked;
    this.useGoods.set(on);
    try {
      localStorage.setItem(GOODS_KEY, on ? '1' : '0');
    } catch {
      /* sin almacenamiento: la elección solo dura esta visita */
    }
  }

  setIncludeStore(event: Event): void {
    const on = (event.target as HTMLInputElement).checked;
    this.includeStore.set(on);
    try {
      localStorage.setItem(STORE_KEY, on ? '1' : '0');
    } catch {
      /* sin almacenamiento: la elección solo dura esta visita */
    }
  }
  readonly expenses = signal<BusinessExpense[]>([]);
  /** Las compras a proveedores: solo para decir cuánto se debe. Si no cargan, esa sección simplemente no sale. */
  readonly purchases = signal<Purchase[]>([]);
  /** Lo que te deben, lo que debes y lo que falta por facturar: la foto de **hoy**. */
  readonly pending = computed(() => moneySnapshot(this.documents(), this.purchases(), this.today));
  readonly isLoading = signal(true);
  readonly loadFailed = signal(false);

  readonly period = signal<PeriodId>('mes');
  /** Hoy, fijo mientras la pantalla está abierta (así los tramos de atraso no cambian a medianoche con la lista a medias). */
  readonly today = todayIso();

  readonly range = computed(() => periodRange(this.period(), this.today));
  readonly summary = computed(() => summarize(this.documents(), this.expenses(), this.range(), this.storeEntries(), this.goodsEntry()));

  /** El período con el que se compara (el anterior), o `null` si no tiene (Todo). */
  readonly previousPeriod = computed(() => previousRange(this.period(), this.today));
  readonly previousSummary = computed(() => {
    const range = this.previousPeriod();
    return range ? summarize(this.documents(), this.expenses(), range, this.storeEntries(), this.goodsEntry()) : null;
  });

  /** Cuánto cambió cada cifra contra el período anterior, en por ciento (`null` = no hay con qué comparar). */
  readonly changes = computed(() => {
    const now = this.summary();
    const before = this.previousSummary();
    return {
      collected: before ? percentChange(now.collected, before.collected) : null,
      expenses: before ? percentChange(now.expenses, before.expenses) : null,
      invoiced: before ? percentChange(now.invoiced, before.invoiced) : null,
    };
  });

  // --- Tendencia ---
  /** Cuántos meses mira la gráfica. */
  readonly trendMonths = signal<6 | 12>(6);
  readonly trend = computed(() => monthlyTrend(this.documents(), this.expenses(), this.today, this.trendMonths(), this.storeEntries(), this.goodsEntry()));
  /** La barra más alta marca la escala: así cada barra es una parte de ese máximo. */
  readonly trendMax = computed(() => Math.max(1, ...this.trend().flatMap((t) => [t.collected, t.expenses])));

  /** El alto de una barra en por ciento de la gráfica (un monto distinto de cero siempre se ve, aunque sea poco). */
  barHeight(amount: number): number {
    return amount <= 0 ? 0 : Math.max(3, Math.round((amount / this.trendMax()) * 100));
  }

  // --- Por facturar ---
  /** Cotizaciones aceptadas que todavía no tienen factura: dinero por facturar. */
  readonly toBill = computed(() => quotesToInvoice(this.documents()));
  readonly toBillTotal = computed(() => round2(this.toBill().reduce((sum, d) => sum + d.total, 0)));

  // --- Recordatorio de cobro ---
  /** El nombre del negocio que firma el recordatorio (de `business_profile`); sin él, "X AutoHub". */
  private readonly businessName = signal('');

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
    // El nombre del negocio es un extra del recordatorio: si no llega, se firma "X AutoHub".
    this.settings.getBusinessProfile().subscribe({ next: (p) => this.businessName.set(p.legalName), error: () => undefined });
  }

  private load(): void {
    forkJoin({
      documents: this.documentsApi.list(),
      expenses: this.expensesApi.list(),
      purchases: this.purchasesApi.list().pipe(catchError(() => of([] as Purchase[]))),
      orders: this.adminApi.getOrders().pipe(catchError(() => of([] as AdminOrderModel[]))),
    }).subscribe({
      next: ({ documents, expenses, purchases, orders }) => {
        this.documents.set(documents);
        this.orders.set(orders);
        this.expenses.set(expenses);
        this.purchases.set(purchases);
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

  /** Se anotaron gastos fijos desde su sección: vuelve a pedir los gastos para que entren al resumen. */
  reloadExpenses(): void {
    this.expensesApi.list().subscribe({
      next: (list) => this.expenses.set(list),
      error: (error: Error) => this.toast.show(error.message, 'error'),
    });
  }

  retry(): void {
    this.isLoading.set(true);
    this.load();
  }

  /** "▲ 12 % más que el período anterior". Vacío si no hay con qué comparar. */
  changeText(percent: number | null): string {
    if (percent === null) return '';
    if (percent === 0) return 'igual que el período anterior';
    return `${percent > 0 ? '▲' : '▼'} ${Math.abs(percent)} % ${percent > 0 ? 'más' : 'menos'} que el período anterior`;
  }

  // --- Exportar ---

  exportCsv(): void {
    const rows = movements(this.documents(), this.expenses(), this.range(), this.storeEntries(), this.goodsEntry());
    if (rows.length === 0) {
      this.toast.show('No hay cobros ni gastos en este período para exportar.', 'error');
      return;
    }
    this.download(new Blob([financeCsv(rows)], { type: 'text/csv;charset=utf-8' }), `finanzas-${this.fileSuffix()}.csv`);
  }

  exportPdf(): void {
    this.settings.getBusinessProfile().subscribe({
      next: (profile) => this.savePdf(profile.legalName),
      // El nombre del negocio es un extra: sin él, el PDF sale con "X AutoHub".
      error: () => this.savePdf(''),
    });
  }

  private savePdf(legalName: string): void {
    const bytes = buildFinancePdf({
      legalName,
      periodLabel: PERIOD_LABELS[this.period()],
      range: this.range(),
      summary: this.summary(),
      receivable: this.receivable(),
      overdue: this.overdueTotal(),
      aging: this.aging(),
    });
    this.download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `finanzas-${this.fileSuffix()}.pdf`);
  }

  private fileSuffix(): string {
    return `${this.period()}-${this.today}`;
  }

  private download(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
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

  /** El enlace de WhatsApp con el recordatorio de una factura **vencida**; vacío si no lo está o no tiene teléfono. */
  reminderLink(doc: BusinessDocument): string {
    const days = this.daysLate(doc);
    if (days <= 0) return '';
    return overdueReminderLink(
      { kind: doc.kind, code: doc.code, customerName: doc.customerName, customerPhone: doc.customerPhone, total: doc.total, validUntil: doc.validUntil, balance: balanceOf(doc) },
      this.businessName() || 'X AutoHub',
      days,
    );
  }

  methodFor(doc: BusinessDocument): PaymentMethod {
    return this.settleMethod()[doc.id] ?? 'transferencia';
  }

  /** El día en que se cobró cada factura (por defecto, hoy). Se puede poner uno pasado. */
  readonly settleDate = signal<Record<string, string>>({});

  dateFor(doc: BusinessDocument): string {
    return this.settleDate()[doc.id] ?? this.today;
  }

  setSettleDate(doc: BusinessDocument, event: Event): void {
    const date = (event.target as HTMLInputElement).value;
    this.settleDate.update((m) => ({ ...m, [doc.id]: date }));
    this.confirmingSettleId.set(null);
  }

  /** Lo que el cliente pagó en esta ocasión, por factura (por defecto, todo el saldo). Un monto menor registra un abono. */
  readonly settleAmount = signal<Record<string, number>>({});

  amountFor(doc: BusinessDocument): number {
    return this.settleAmount()[doc.id] ?? balanceOf(doc);
  }

  setSettleAmount(doc: BusinessDocument, event: Event): void {
    const amount = Number((event.target as HTMLInputElement).value);
    this.settleAmount.update((m) => ({ ...m, [doc.id]: round2(amount) }));
    this.confirmingSettleId.set(null);
  }

  /** ¿El monto escrito salda la factura? Si no, el botón registra un abono y no la marca pagada. */
  paysAll(doc: BusinessDocument): boolean {
    return round2(this.amountFor(doc)) >= round2(balanceOf(doc));
  }

  setSettleMethod(doc: BusinessDocument, event: Event): void {
    const method = (event.target as HTMLSelectElement).value as PaymentMethod;
    this.settleMethod.update((m) => ({ ...m, [doc.id]: method }));
    this.confirmingSettleId.set(null);
  }

  /** El primer toque pide confirmar; el segundo registra el cobro por el monto escrito (por defecto todo el saldo, que deja la factura Pagada), con la fecha elegida (hoy si no se cambia). */
  settle(doc: BusinessDocument): void {
    if (this.settlingId() !== null) return;
    const amountProblem = paymentAmountProblem(this.amountFor(doc), balanceOf(doc));
    if (amountProblem) {
      this.confirmingSettleId.set(null);
      this.toast.show(amountProblem, 'error');
      return;
    }
    if (this.confirmingSettleId() !== doc.id) {
      this.confirmingSettleId.set(doc.id);
      return;
    }
    const dateProblem = paymentDateProblem(this.dateFor(doc), this.today);
    if (dateProblem) {
      this.confirmingSettleId.set(null);
      this.toast.show(dateProblem, 'error');
      return;
    }

    this.settlingId.set(doc.id);
    const payment = {
      id: newPaymentId(),
      date: this.dateFor(doc),
      amount: this.amountFor(doc),
      method: this.methodFor(doc),
      note: '',
    };
    this.documentsApi.addPayment(doc, payment).subscribe({
      next: (saved) => {
        this.settlingId.set(null);
        this.confirmingSettleId.set(null);
        this.settleAmount.update(({ [doc.id]: _drop, ...rest }) => rest);
        this.documents.update((list) => list.map((d) => (d.id === saved.id ? saved : d)));
        this.toast.show(saved.status === 'pagada' ? `${saved.code} quedó pagada.` : `Abono de RD$ ${payment.amount.toFixed(2)} registrado en ${saved.code}. Pendiente RD$ ${balanceOf(saved).toFixed(2)}.`);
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
