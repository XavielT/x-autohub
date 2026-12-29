import { BusinessDocument } from '../models/business-document.model';
import { Purchase } from '../models/purchase.model';
import { overdueDays } from './document-overdue';
import { round2 } from './document-totals';
import { balanceOf, openInvoices, quotesToInvoice } from './finance-summary';
import { payableTotal } from './purchase-rules';

/** El dinero pendiente del negocio **hoy** (no de un período): lo que te deben, lo que debes y lo que falta por facturar. */
export interface MoneySnapshot {
  /** Saldo de las facturas emitidas con saldo. */
  receivable: number;
  receivableCount: number;
  /** De esas, las que ya pasaron su fecha de vencimiento. */
  overdueCount: number;
  overdueTotal: number;
  /** Cotizaciones aceptadas sin factura. */
  toBillCount: number;
  toBillTotal: number;
  /** Compras a proveedores sin pagar (no canceladas). */
  payable: number;
  payableCount: number;
  /** Por cobrar menos por pagar: positivo, te deben más de lo que debes. */
  position: number;
}

export function moneySnapshot(documents: readonly BusinessDocument[], purchases: readonly Purchase[], today: string): MoneySnapshot {
  const open = openInvoices(documents, today);
  const overdue = open.filter((d) => overdueDays(d, today) > 0);
  const toBill = quotesToInvoice(documents);
  const payable = payableTotal(purchases);
  const receivable = round2(open.reduce((sum, d) => sum + balanceOf(d), 0));

  return {
    receivable,
    receivableCount: open.length,
    overdueCount: overdue.length,
    overdueTotal: round2(overdue.reduce((sum, d) => sum + balanceOf(d), 0)),
    toBillCount: toBill.length,
    toBillTotal: round2(toBill.reduce((sum, d) => sum + d.total, 0)),
    payable,
    payableCount: purchases.filter((p) => p.expenseId === null && p.status !== 'cancelada').length,
    position: round2(receivable - payable),
  };
}
