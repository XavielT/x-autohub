import { BusinessExpense, ExpenseDraft, RecurringDraft, RecurringExpense, EXPENSE_CATEGORIES } from '../models/business-expense.model';
import { PAYMENT_METHODS } from './document-payments';

/**
 * Gastos fijos: una plantilla da un gasto por mes, el día que dice (1 a 28). Aquí se decide **qué falta por generar** hoy; la base
 * impide el duplicado de un mismo mes (índice único de la 0071) y el panel solo los crea cuando alguien lo pide.
 */

/** `YYYY-MM` de una fecha `YYYY-MM-DD`. */
export const monthOf = (iso: string): string => iso.slice(0, 7);

/** La fecha de una plantilla en el mes de `today`: `YYYY-MM-DD`. */
export function dueDate(template: Pick<RecurringExpense, 'dayOfMonth'>, today: string): string {
  return `${monthOf(today)}-${String(template.dayOfMonth).padStart(2, '0')}`;
}

/**
 * Las plantillas activas que ya tocaron este mes (su día ya llegó) y todavía no tienen su gasto. Una plantilla cuyo día no ha
 * llegado no se ofrece: se generaría un gasto de una fecha que aún no ocurre.
 */
export function pendingRecurring(
  templates: readonly RecurringExpense[],
  expenses: readonly Pick<BusinessExpense, 'recurringId' | 'date'>[],
  today: string,
): RecurringExpense[] {
  const month = monthOf(today);
  const done = new Set(expenses.filter((e) => e.recurringId && monthOf(e.date) === month).map((e) => e.recurringId));
  return templates
    .filter((t) => t.isActive && dueDate(t, today) <= today && !done.has(t.id))
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'es'));
}

/** El gasto que sale de una plantilla este mes. La nota dice de cuál fue, para reconocerlo en la lista. */
export function expenseFromRecurring(template: RecurringExpense, today: string): ExpenseDraft {
  return {
    id: null,
    date: dueDate(template, today),
    amount: template.amount,
    category: template.category,
    vendor: template.vendor,
    method: template.method,
    note: `Gasto fijo: ${template.name}`,
    recurringId: template.id,
  };
}

/** Lo que falta para poder guardar una plantilla, o `null` si está bien. La base lo vuelve a exigir (0071). */
export function validateRecurringDraft(draft: RecurringDraft): string | null {
  if (!draft.name.trim()) return 'Ponle un nombre al gasto fijo (por ejemplo, "Alquiler del local").';
  if (!Number.isFinite(draft.amount) || draft.amount <= 0) return 'Escribe cuánto es cada mes (más de cero).';
  if (!EXPENSE_CATEGORIES.includes(draft.category)) return 'Elige en qué se gasta.';
  if (!PAYMENT_METHODS.includes(draft.method)) return 'Elige cómo se paga.';
  if (!Number.isInteger(draft.dayOfMonth) || draft.dayOfMonth < 1 || draft.dayOfMonth > 28) {
    return 'El día del mes tiene que estar entre 1 y 28 (así existe en todos los meses).';
  }
  return null;
}
