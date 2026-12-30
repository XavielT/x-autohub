import { BusinessDocument, PAYMENT_METHOD_LABELS } from '../models/business-document.model';
import { BusinessExpense, EXPENSE_CATEGORY_LABELS } from '../models/business-expense.model';
import { StoreSale } from './store-income';
import { GoodsCost } from './cost-of-goods';
import { PDF_PAGE, PdfColor, PdfDoc, approxTextWidth } from './simple-pdf';
import { AGING_LABELS, AgingBucket, DateRange, FinanceSummary, inRange } from './finance-summary';

/**
 * Lo que sale de la pantalla de Finanzas hacia un archivo: un CSV con cada cobro y cada gasto del período (para abrir en
 * Excel) y un PDF de una o dos hojas con el resumen.
 */

const money = (n: number): string => n.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Una celda de CSV. Se entrecomilla si hace falta y, si empieza con `=`, `+`, `-` o `@`, se le antepone un apóstrofo: un
 * nombre de cliente o una nota así se abriría en Excel como una fórmula.
 */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text) && typeof value === 'string') text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export interface MovementRow {
  date: string;
  type: 'Cobro' | 'Venta tienda' | 'Costo mercancía' | 'Gasto';
  concept: string;
  detail: string;
  method: string;
  /** Lo que entró (cobros). */
  income: number | null;
  /** Lo que salió (gastos). */
  outgo: number | null;
}

/** Los cobros y gastos del período, del más viejo al más reciente. Una factura anulada o en borrador no cuenta (igual que el resumen). */
export function movements(documents: readonly BusinessDocument[], expenses: readonly BusinessExpense[], range: DateRange, store: readonly StoreSale[] = [], goods: GoodsCost | null = null): MovementRow[] {
  const rows: MovementRow[] = [];

  for (const g of goods?.sales ?? []) {
    if (!(g.cost > 0) || !inRange(g.date, range)) continue;
    rows.push({ date: g.date, type: 'Costo mercancía', concept: `${g.code} · ${g.customer}`, detail: 'Estimado con el último costo de compra', method: '', income: null, outgo: g.cost });
  }

  for (const s of store) {
    if (!(s.amount > 0) || !inRange(s.date, range)) continue;
    rows.push({ date: s.date, type: 'Venta tienda', concept: `${s.code} · ${s.customer}`, detail: '', method: 'Tienda en línea', income: s.amount, outgo: null });
  }

  for (const doc of documents) {
    if (doc.kind !== 'factura' || doc.status === 'anulada' || doc.status === 'borrador') continue;
    for (const p of doc.payments) {
      if (!(p.amount > 0) || !inRange(p.date, range)) continue;
      rows.push({
        date: p.date,
        type: 'Cobro',
        concept: `${doc.code} · ${doc.customerName || 'Sin nombre'}`,
        detail: p.note,
        method: PAYMENT_METHOD_LABELS[p.method],
        income: p.amount,
        outgo: null,
      });
    }
  }

  for (const e of expenses) {
    if (!inRange(e.date, range) || goods?.excludeExpenseIds.has(e.id)) continue;
    rows.push({
      date: e.date,
      type: 'Gasto',
      concept: EXPENSE_CATEGORY_LABELS[e.category],
      detail: [e.vendor, e.note].filter(Boolean).join(' · '),
      method: PAYMENT_METHOD_LABELS[e.method],
      income: null,
      outgo: e.amount,
    });
  }

  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.date.localeCompare(b.r.date) || a.i - b.i)
    .map((x) => x.r);
}

/** El CSV (con BOM, para que Excel lea bien las tildes y la ñ) de los movimientos y una fila final con los totales. */
export function financeCsv(rows: readonly MovementRow[]): string {
  const header = ['Fecha', 'Tipo', 'Concepto', 'Detalle', 'Método', 'Entrada RD$', 'Salida RD$'];
  const lines = [header.map(csvCell).join(',')];
  let income = 0;
  let outgo = 0;

  for (const r of rows) {
    income += r.income ?? 0;
    outgo += r.outgo ?? 0;
    lines.push(
      [r.date, r.type, r.concept, r.detail, r.method, r.income === null ? '' : r.income.toFixed(2), r.outgo === null ? '' : r.outgo.toFixed(2)]
        .map(csvCell)
        .join(','),
    );
  }

  lines.push(['', 'Total', '', '', '', income.toFixed(2), outgo.toFixed(2)].map(csvCell).join(','));
  lines.push(['', 'Utilidad', '', '', '', (income - outgo).toFixed(2), ''].map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

const BLACK: PdfColor = [0.07, 0.07, 0.07];
const AMBER: PdfColor = [1, 0.702, 0];
const WHITE: PdfColor = [1, 1, 1];
const GRAY: PdfColor = [0.4, 0.4, 0.4];
const GREEN: PdfColor = [0.1, 0.5, 0.25];
const RED: PdfColor = [0.75, 0.15, 0.15];
const MARGIN = 48;
const BOTTOM = PDF_PAGE.height - 70;

export interface FinancePdfInput {
  legalName?: string;
  periodLabel: string;
  range: DateRange;
  summary: FinanceSummary;
  receivable: number;
  overdue: number;
  aging: readonly AgingBucket[];
  date?: Date;
}

const rangeText = (r: DateRange): string => {
  if (r.from === null && r.to === null) return 'Todo el historial';
  const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${r.from ? fmt(r.from) : 'el principio'} al ${r.to ? fmt(r.to) : 'hoy'}`;
};

/** El resumen financiero en PDF: utilidad, cobrado por método, gastos por categoría y lo que falta por cobrar. */
export function buildFinancePdf(input: FinancePdfInput): Uint8Array {
  const doc = new PdfDoc('Resumen financiero - X AutoHub');
  const { summary } = input;
  const when = (input.date ?? new Date()).toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' });

  const footer = (page: ReturnType<PdfDoc['addPage']>) => {
    page.line(MARGIN, PDF_PAGE.height - 56, PDF_PAGE.width - MARGIN, PDF_PAGE.height - 56, [0.82, 0.82, 0.82]);
    page.text(`Generado el ${when}. Cuentas de caja: el cobro cuenta el día del abono.`, MARGIN, PDF_PAGE.height - 38, 9, 'regular', GRAY);
  };

  const newPage = (first: boolean) => {
    const page = doc.addPage();
    if (first) {
      page.rect(0, 0, PDF_PAGE.width, 104, { fill: BLACK });
      page.rect(0, 104, PDF_PAGE.width, 5, { fill: AMBER });
      page.text(input.legalName?.trim() || 'X AutoHub', MARGIN, 48, 24, 'bold', AMBER);
      page.text('Resumen financiero', MARGIN, 76, 14, 'bold', WHITE);
      const right = `${input.periodLabel} · ${rangeText(input.range)}`;
      page.text(right, PDF_PAGE.width - MARGIN - approxTextWidth(right, 9), 76, 9, 'regular', WHITE);
    } else {
      page.rect(0, 0, PDF_PAGE.width, 44, { fill: BLACK });
      page.rect(0, 44, PDF_PAGE.width, 4, { fill: AMBER });
      page.text('Resumen financiero (continuación)', MARGIN, 29, 12, 'bold', WHITE);
    }
    return page;
  };

  let page = newPage(true);
  let y = 148;

  const ensure = (height: number) => {
    if (y + height <= BOTTOM) return;
    footer(page);
    page = newPage(false);
    y = 84;
  };

  const heading = (text: string) => {
    ensure(40);
    y += 14;
    page.text(text, MARGIN, y, 13, 'bold', BLACK);
    page.line(MARGIN, y + 6, PDF_PAGE.width - MARGIN, y + 6, AMBER, 1.5);
    y += 26;
  };

  const row = (label: string, value: string, color: PdfColor = BLACK, bold = false) => {
    ensure(18);
    page.text(label, MARGIN, y, 11, bold ? 'bold' : 'regular', BLACK);
    const text = `RD$ ${value}`;
    page.text(text, PDF_PAGE.width - MARGIN - approxTextWidth(text, 11, bold ? 'bold' : 'regular'), y, 11, bold ? 'bold' : 'regular', color);
    y += 18;
  };

  heading('Resultado del período');
  row(`Cobrado (${summary.paymentsCount} ${summary.paymentsCount === 1 ? 'pago' : 'pagos'}${summary.storeCount > 0 ? ` y ${summary.storeCount} ${summary.storeCount === 1 ? 'venta' : 'ventas'} de la tienda` : ''})`, money(summary.collected));
  if (summary.storeCollected > 0) {
    row('  Taller (abonos de facturas)', money(summary.workshopCollected), GRAY);
    row('  Tienda en línea', money(summary.storeCollected), GRAY);
  }
  row('Gastos', money(summary.expenses));
  if (summary.goodsCoverage !== null || summary.goodsCost > 0) {
    row(`Costo de la mercancía vendida (estimado, cubre ${Math.round((summary.goodsCoverage ?? 0) * 100)} %)`, money(summary.goodsCost));
  }
  row(summary.net < 0 ? 'Pérdida' : 'Utilidad', money(summary.net), summary.net < 0 ? RED : GREEN, true);
  row('Facturado en el período', money(summary.invoiced), GRAY);

  if (summary.collectedByMethod.length > 0) {
    heading('Cobrado por método');
    for (const m of summary.collectedByMethod) row(PAYMENT_METHOD_LABELS[m.method], money(m.amount));
  }

  if (summary.expensesByCategory.length > 0) {
    heading('Gastos por categoría');
    for (const c of summary.expensesByCategory) {
      const percent = summary.expenses > 0 ? Math.round((c.amount / summary.expenses) * 100) : 0;
      row(`${EXPENSE_CATEGORY_LABELS[c.category]} (${percent} %)`, money(c.amount));
    }
  }

  heading('Por cobrar hoy');
  row('Total pendiente', money(input.receivable), BLACK, true);
  if (input.overdue > 0) row('De eso, ya vencido', money(input.overdue), RED);
  for (const b of input.aging) row(`${AGING_LABELS[b.id]} (${b.count} ${b.count === 1 ? 'factura' : 'facturas'})`, money(b.total), GRAY);

  footer(page);
  return doc.build();
}
