import { DocumentPayment, DocumentStatus, PaymentMethod } from '../models/business-document.model';
import { round2 } from './document-totals';

/**
 * Los cobros de una factura: abonos con fecha, monto, método y nota.
 *
 * Lo cobrado es la suma de los abonos, y **esa suma la calcula Postgres al guardar** (`business_documents_prepare()`, 0066);
 * aquí se calcula igual para mostrarla al instante. El pendiente es el total menos lo cobrado (`document-totals.ts`).
 */

export const PAYMENT_METHODS: readonly PaymentMethod[] = ['efectivo', 'transferencia', 'tarjeta', 'cheque', 'otro'];

let seq = 0;
/** Un id propio para cada abono (sirve para quitarlo). */
export const newPaymentId = (): string => `p${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Lo cobrado: la suma de los abonos, a centavos. */
export function sumPayments(payments: readonly { amount: number }[]): number {
  return round2(payments.reduce((sum, p) => sum + (Number.isFinite(p.amount) && p.amount > 0 ? p.amount : 0), 0));
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Lo que falta para poder registrar un abono, o `null` si está bien.
 * No se acepta más que lo pendiente: un abono mayor casi siempre es un error de digitación, y lo que se cobró de más no es un abono.
 */
export function validatePayment(
  payment: { date: string; amount: number },
  balance: number,
): string | null {
  if (!ISO_DATE.test(payment.date) || Number.isNaN(Date.parse(payment.date))) return 'Elige la fecha del pago.';
  if (!Number.isFinite(payment.amount) || payment.amount <= 0) return 'Escribe cuánto se pagó (más de cero).';
  if (round2(payment.amount) > round2(balance)) {
    return `El abono es mayor que lo pendiente (RD$ ${balance.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`;
  }
  return null;
}

/**
 * El estado que le toca a una factura según su saldo: al llegar a cero pasa de Emitida a Pagada, y si un abono se quita y
 * vuelve a haber saldo, de Pagada a Emitida. Los demás estados (borrador, anulada) no se tocan.
 */
export function statusForBalance(status: DocumentStatus, balance: number): DocumentStatus {
  if (status === 'emitida' && balance <= 0) return 'pagada';
  if (status === 'pagada' && balance > 0) return 'emitida';
  return status;
}

/** Por qué no sirve esta fecha de pago, o `null`: tiene que ser una fecha real y no del futuro (un pago que aún no ocurrió no se registra). */
export function paymentDateProblem(date: string, today: string): string | null {
  if (!ISO_DATE.test(date) || Number.isNaN(Date.parse(date))) return 'Elige la fecha en que se pagó.';
  if (date > today) return 'La fecha del pago no puede ser futura: elige el día en que se pagó.';
  return null;
}

/** Por qué no sirve este monto de cobro, o `null`: tiene que ser mayor que cero y no pasar de lo pendiente (un cobro de más no se registra). */
export function paymentAmountProblem(amount: number, balance: number): string | null {
  if (!Number.isFinite(amount) || round2(amount) <= 0) return 'Escribe cuánto pagó el cliente.';
  if (round2(amount) > round2(balance)) return `El monto no puede ser mayor que lo pendiente (RD$ ${round2(balance).toFixed(2)}).`;
  return null;
}

/**
 * El estado de una factura ya emitida según su saldo, solo si tiene total (una factura en cero no se "salda"). Es la misma regla
 * que aplica la base (0075): una Emitida cobrada por completo pasa a Pagada, y una Pagada con saldo vuelve a Emitida.
 */
export function settleStatus(status: DocumentStatus, total: number, paid: number): DocumentStatus {
  return total > 0 ? statusForBalance(status, round2(total - paid)) : status;
}

/** Lo que impide ponerle este estado a una factura con esos cobros, o `null` si se puede. Lo repite la base (0075). */
export function invoiceStatusProblem(status: DocumentStatus, total: number, paid: number, paymentCount: number): string | null {
  if (status === 'borrador' && paymentCount > 0) return 'Una factura con cobros no puede volver a borrador: quita primero los abonos.';
  if (status === 'pagada' && total > 0 && round2(total - paid) > 0) return 'Una factura pasa a Pagada cuando está cobrada por completo: registra el abono.';
  return null;
}

/** La fecha del último abono (`YYYY-MM-DD`): el día en que se terminó de pagar, cuando el saldo es cero. */
export function lastPaymentDate(payments: readonly DocumentPayment[]): string | null {
  const dates = payments.map((p) => p.date).filter((d) => ISO_DATE.test(d));
  return dates.length === 0 ? null : dates.reduce((a, b) => (a > b ? a : b));
}

/** Los abonos del más viejo al más nuevo (por fecha y, a igual fecha, en el orden en que se registraron). */
export function sortedPayments(payments: readonly DocumentPayment[]): DocumentPayment[] {
  return payments
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.date.localeCompare(b.p.date) || a.i - b.i)
    .map((x) => x.p);
}

/** Los datos de un recibo: un abono de una factura, con lo cobrado y lo pendiente justo después de él. */
export interface PaymentReceiptData {
  payment: DocumentPayment;
  /** Su lugar entre los abonos de la factura, del más viejo al más nuevo (1 es el primero). */
  number: number;
  /** Lo cobrado antes de este abono. */
  paidBefore: number;
  /** Lo cobrado con este abono incluido. */
  paidAfter: number;
  /** Lo que queda por cobrar después de este abono (0 si lo saldó). */
  balanceAfter: number;
}

/** El recibo de un abono, o `null` si la factura no lo tiene. El saldo sale del total de la factura y de los abonos hasta ese. */
export function receiptOf(total: number, payments: readonly DocumentPayment[], paymentId: string): PaymentReceiptData | null {
  const ordered = sortedPayments(payments);
  const at = ordered.findIndex((p) => p.id === paymentId);
  if (at < 0) return null;
  const paidBefore = sumPayments(ordered.slice(0, at));
  const paidAfter = sumPayments(ordered.slice(0, at + 1));
  return { payment: ordered[at], number: at + 1, paidBefore, paidAfter, balanceAfter: Math.max(0, round2(total - paidAfter)) };
}
