import { BusinessDocument, PaymentMethod } from '../models/business-document.model';
import { BusinessExpense, ExpenseCategory } from '../models/business-expense.model';
import { addDaysIso, round2 } from './document-totals';
import { isOpenInvoice, overdueDays } from './document-overdue';
import { StoreSale } from './store-income';
import { GoodsCost } from './cost-of-goods';

/**
 * Las cuentas del negocio, a la manera de caja: **lo cobrado cuenta el día del abono, no el de la factura**, y lo gastado el
 * día del gasto. La utilidad es la diferencia. Nada de esto se guarda: se calcula al abrir la pantalla.
 *
 * Las ventas de la tienda en línea (`StoreSale`, ya con el pago confirmado) son un ingreso aparte que se suma a lo cobrado el día en
 * que se confirmó el pago; `workshopCollected` y `storeCollected` dicen de dónde vino cada parte. Sin ellas, todo queda como antes.
 *
 * Una factura anulada no cuenta (ni su facturado ni sus abonos): si ya se había cobrado algo, devolverlo es un gasto que se
 * anota aparte. Las cotizaciones no cuentan: no son dinero.
 */

export type PeriodId = 'mes' | 'mes_pasado' | 'ultimos_90' | 'anio' | 'todo';

export const PERIODS: readonly PeriodId[] = ['mes', 'mes_pasado', 'ultimos_90', 'anio', 'todo'];

export const PERIOD_LABELS: Record<PeriodId, string> = {
  mes: 'Este mes',
  mes_pasado: 'Mes pasado',
  ultimos_90: 'Últimos 90 días',
  anio: 'Este año',
  todo: 'Todo',
};

/** Un rango de fechas `YYYY-MM-DD`, extremos incluidos. `null` = sin límite de ese lado. */
export interface DateRange {
  from: string | null;
  to: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** El último día de un mes (`month` de 1 a 12). */
const lastDay = (year: number, month: number): number => new Date(year, month, 0).getDate();

/** El rango de un período, visto desde `today` (`YYYY-MM-DD`). */
export function periodRange(period: PeriodId, today: string): DateRange {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));

  switch (period) {
    case 'mes':
      return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay(year, month))}` };
    case 'mes_pasado': {
      const y = month === 1 ? year - 1 : year;
      const m = month === 1 ? 12 : month - 1;
      return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}` };
    }
    case 'ultimos_90':
      return { from: addDaysIso(today, -89), to: today };
    case 'anio':
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    case 'todo':
      return { from: null, to: null };
  }
}

/**
 * El período que se compara con `period`: el mes anterior para "Este mes", el mes antes del pasado para "Mes pasado", los 90
 * días previos y el año anterior. "Todo" no tiene con qué compararse. Para un mes en curso se compara contra el mes **completo**
 * anterior: a mitad de mes habrá menos cobrado, y la pantalla lo dice.
 */
export function previousRange(period: PeriodId, today: string): DateRange | null {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  switch (period) {
    case 'mes':
      return periodRange('mes_pasado', today);
    case 'mes_pasado': {
      const y = month <= 2 ? year - 1 : year;
      const m = month <= 2 ? month + 10 : month - 2;
      return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}` };
    }
    case 'ultimos_90':
      return { from: addDaysIso(today, -179), to: addDaysIso(today, -90) };
    case 'anio':
      return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    case 'todo':
      return null;
  }
}

/** Cuánto cambió `current` respecto a `previous`, en por ciento entero. `null` si no hay base (el anterior es cero). */
export function percentChange(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function inRange(date: string, range: DateRange): boolean {
  return (range.from === null || date >= range.from) && (range.to === null || date <= range.to);
}

export interface MethodTotal {
  method: PaymentMethod;
  amount: number;
}

export interface CategoryTotal {
  category: ExpenseCategory;
  amount: number;
}

export interface FinanceSummary {
  /** Lo que se cobró en el período: abonos del taller con fecha dentro, más las ventas de la tienda si se incluyen. */
  collected: number;
  /** La parte de `collected` que son abonos de facturas del taller. */
  workshopCollected: number;
  /** La parte de `collected` que son ventas de la tienda en línea (0 si no se incluyen). */
  storeCollected: number;
  /** Cuántas ventas de la tienda entraron en el período. */
  storeCount: number;
  /** El costo estimado de la mercancía vendida por la tienda en el período (0 si no se mide así). Ya está restado de `net`. */
  goodsCost: number;
  /** De 0 a 1: qué parte de las unidades vendidas tiene costo conocido; `null` si no se mide el costo de lo vendido o no hubo ventas. */
  goodsCoverage: number | null;
  /** Lo que se dejó de contar como gasto por ser compras de inventario (su dinero está en `goodsCost`). */
  inventoryPurchases: number;
  /** Cuántos abonos fueron. */
  paymentsCount: number;
  /** Lo que se facturó en el período (facturas emitidas o pagadas con fecha de emisión dentro). */
  invoiced: number;
  /** Lo que se gastó en el período. */
  expenses: number;
  /** Lo cobrado menos lo gastado. Puede ser negativo. */
  net: number;
  collectedByMethod: MethodTotal[];
  expensesByCategory: CategoryTotal[];
}

/** Las cuentas de un período. Todo en centavos redondeados. */
export function summarize(
  documents: readonly BusinessDocument[],
  expenses: readonly BusinessExpense[],
  range: DateRange,
  store: readonly StoreSale[] = [],
  goods: GoodsCost | null = null,
): FinanceSummary {
  const methods = new Map<PaymentMethod, number>();
  let collected = 0;
  let paymentsCount = 0;
  let invoiced = 0;

  for (const doc of documents) {
    if (doc.kind !== 'factura' || doc.status === 'anulada' || doc.status === 'borrador') continue;
    if (inRange(doc.issueDate, range)) invoiced += doc.total;
    for (const p of doc.payments) {
      if (!(p.amount > 0) || !inRange(p.date, range)) continue;
      collected += p.amount;
      paymentsCount += 1;
      methods.set(p.method, (methods.get(p.method) ?? 0) + p.amount);
    }
  }

  const storeInRange = store.filter((s) => s.amount > 0 && inRange(s.date, range));
  const storeTotal = storeInRange.reduce((sum, s) => sum + s.amount, 0);

  const categories = new Map<ExpenseCategory, number>();
  let spent = 0;
  let inventoryPurchases = 0;
  for (const e of expenses) {
    if (!inRange(e.date, range)) continue;
    if (goods?.excludeExpenseIds.has(e.id)) {
      inventoryPurchases += e.amount;
      continue;
    }
    spent += e.amount;
    categories.set(e.category, (categories.get(e.category) ?? 0) + e.amount);
  }

  const goodsInRange = goods ? goods.sales.filter((s) => inRange(s.date, range)) : [];
  const goodsTotal = goodsInRange.reduce((sum, s) => sum + s.cost, 0);
  const goodsUnits = goodsInRange.reduce((sum, s) => sum + s.units, 0);
  const goodsCosted = goodsInRange.reduce((sum, s) => sum + s.costedUnits, 0);

  const byAmountDesc = <T extends { amount: number }>(a: T, b: T) => b.amount - a.amount;

  return {
    collected: round2(collected + storeTotal),
    workshopCollected: round2(collected),
    storeCollected: round2(storeTotal),
    storeCount: storeInRange.length,
    paymentsCount,
    invoiced: round2(invoiced),
    expenses: round2(spent),
    goodsCost: round2(goodsTotal),
    goodsCoverage: goods && goodsUnits > 0 ? goodsCosted / goodsUnits : null,
    inventoryPurchases: round2(inventoryPurchases),
    net: round2(collected + storeTotal - spent - goodsTotal),
    collectedByMethod: [...methods].map(([method, amount]) => ({ method, amount: round2(amount) })).sort(byAmountDesc),
    expensesByCategory: [...categories].map(([category, amount]) => ({ category, amount: round2(amount) })).sort(byAmountDesc),
  };
}

export interface MonthTrend {
  /** `YYYY-MM`. */
  month: string;
  /** "dic 26". */
  label: string;
  collected: number;
  expenses: number;
  net: number;
}

const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** `YYYY-MM` sumando meses (negativo = hacia atrás). */
export function addMonths(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/**
 * Lo cobrado, lo gastado y la utilidad de cada uno de los últimos `months` meses (el actual al final), con las mismas reglas de
 * caja del resumen. Un mes sin movimientos sale en cero: el hueco también es información.
 */
export function monthlyTrend(
  documents: readonly BusinessDocument[],
  expenses: readonly BusinessExpense[],
  today: string,
  months: number,
  store: readonly StoreSale[] = [],
  goods: GoodsCost | null = null,
): MonthTrend[] {
  const current = today.slice(0, 7);
  return Array.from({ length: months }, (_, i) => {
    const month = addMonths(current, i - (months - 1));
    const [y, m] = month.split('-').map(Number);
    const range = { from: `${month}-01`, to: `${month}-${pad(lastDay(y, m))}` };
    const s = summarize(documents, expenses, range, store, goods);
    return { month, label: `${SHORT_MONTHS[m - 1]} ${String(y).slice(2)}`, collected: s.collected, expenses: s.expenses, net: s.net };
  });
}

/**
 * Las cotizaciones aceptadas que todavía no tienen factura (una factura anulada no cuenta): es dinero por facturar. Las más
 * viejas primero, que son las que ya se debieron facturar.
 */
export function quotesToInvoice(documents: readonly BusinessDocument[]): BusinessDocument[] {
  const invoiced = new Set(documents.filter((d) => d.kind === 'factura' && d.sourceId && d.status !== 'anulada').map((d) => d.sourceId));
  return documents
    .filter((d) => d.kind === 'cotizacion' && d.status === 'aceptada' && !invoiced.has(d.id))
    .sort((a, b) => a.issueDate.localeCompare(b.issueDate) || a.number - b.number);
}

export type AgingBucketId = 'al_dia' | 'd1_30' | 'd31_60' | 'd61_mas';

export const AGING_LABELS: Record<AgingBucketId, string> = {
  al_dia: 'Al día',
  d1_30: '1 a 30 días',
  d31_60: '31 a 60 días',
  d61_mas: 'Más de 60 días',
};

export interface AgingBucket {
  id: AgingBucketId;
  label: string;
  count: number;
  total: number;
}

/** Lo que le falta por cobrar a una factura. */
export const balanceOf = (doc: Pick<BusinessDocument, 'total' | 'paid'>): number => round2(doc.total - doc.paid);

/** En qué tramo de atraso cae una factura con saldo, visto desde `today`. */
export function agingBucketOf(doc: BusinessDocument, today: string): AgingBucketId {
  const late = overdueDays(doc, today);
  if (late <= 0) return 'al_dia';
  if (late <= 30) return 'd1_30';
  if (late <= 60) return 'd31_60';
  return 'd61_mas';
}

/** Las facturas con saldo, las más atrasadas primero (y a igual atraso, las de más saldo). */
export function openInvoices(documents: readonly BusinessDocument[], today: string): BusinessDocument[] {
  return documents
    .filter((d) => isOpenInvoice(d))
    .sort((a, b) => overdueDays(b, today) - overdueDays(a, today) || balanceOf(b) - balanceOf(a));
}

/** Las cuentas por cobrar, por antigüedad. Siempre trae los cuatro tramos, aunque estén en cero. */
export function agingBuckets(documents: readonly BusinessDocument[], today: string): AgingBucket[] {
  const order: AgingBucketId[] = ['al_dia', 'd1_30', 'd31_60', 'd61_mas'];
  const buckets = new Map<AgingBucketId, AgingBucket>(order.map((id) => [id, { id, label: AGING_LABELS[id], count: 0, total: 0 }]));

  for (const doc of documents) {
    if (!isOpenInvoice(doc)) continue;
    const bucket = buckets.get(agingBucketOf(doc, today))!;
    bucket.count += 1;
    bucket.total = round2(bucket.total + balanceOf(doc));
  }

  return order.map((id) => buckets.get(id)!);
}
