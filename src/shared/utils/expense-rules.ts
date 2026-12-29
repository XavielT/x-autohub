import { EXPENSE_CATEGORIES, ExpenseDraft } from '../models/business-expense.model';
import { PAYMENT_METHODS } from './document-payments';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Lo que falta para poder guardar un gasto, o `null` si está bien. La base lo vuelve a exigir (`business_expenses`, 0070):
 * monto mayor que cero y categoría y método de la lista.
 */
export function validateExpenseDraft(draft: ExpenseDraft): string | null {
  if (!ISO_DATE.test(draft.date) || Number.isNaN(Date.parse(draft.date))) return 'Elige la fecha del gasto.';
  if (!Number.isFinite(draft.amount) || draft.amount <= 0) return 'Escribe cuánto se gastó (más de cero).';
  if (!EXPENSE_CATEGORIES.includes(draft.category)) return 'Elige en qué se gastó.';
  if (!PAYMENT_METHODS.includes(draft.method)) return 'Elige cómo se pagó.';
  return null;
}
