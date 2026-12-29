import { FINANCE_TARGET_KEYS, FinanceTargetKey, FinanceTargets } from '../models/business-expense.model';
import { round2 } from './document-totals';

/** Cuánto se lleva de una meta o de un presupuesto. */
export interface TargetProgress {
  /** Lo que llevas (cobrado o gastado) este mes. */
  actual: number;
  target: number;
  /** El avance en por ciento entero, sin tope (puede pasar de 100). */
  percent: number;
  /** Lo que falta para llegar. 0 si ya se llegó o se pasó. */
  remaining: number;
  /** Cuánto se pasó. 0 si no. */
  over: number;
}

export function targetProgress(actual: number, target: number): TargetProgress {
  const safe = Math.max(actual, 0);
  return {
    actual: round2(safe),
    target: round2(target),
    percent: target > 0 ? Math.round((safe / target) * 100) : 0,
    remaining: round2(Math.max(target - safe, 0)),
    over: round2(Math.max(safe - target, 0)),
  };
}

/**
 * El estado de un presupuesto de gasto: "bien" por debajo del 80 %, "cerca" del 80 % al 100 % y "pasado" cuando lo gastado lo
 * supera. Una meta de cobros no usa esto: ahí pasarse es bueno.
 */
export type BudgetState = 'bien' | 'cerca' | 'pasado';

export function budgetState(progress: Pick<TargetProgress, 'percent' | 'over'>): BudgetState {
  if (progress.over > 0) return 'pasado';
  return progress.percent >= 80 ? 'cerca' : 'bien';
}

/** Lo que se escribió en el formulario (texto por clave) convertido a metas: vacío, cero o inválido = sin meta. */
export function targetsFromInputs(inputs: Partial<Record<FinanceTargetKey, string>>): FinanceTargets {
  const out: FinanceTargets = {};
  for (const key of FINANCE_TARGET_KEYS) {
    const value = Number((inputs[key] ?? '').trim().replace(/,/g, ''));
    if (Number.isFinite(value) && value > 0) out[key] = round2(value);
  }
  return out;
}

/** Algo que impide guardar lo escrito, o `null`. Un valor negativo o que no es número se dice en vez de borrarse en silencio. */
export function validateTargetInputs(inputs: Partial<Record<FinanceTargetKey, string>>): string | null {
  for (const key of FINANCE_TARGET_KEYS) {
    const raw = (inputs[key] ?? '').trim().replace(/,/g, '');
    if (raw === '') continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return 'Escribe solo montos (números de cero en adelante). Déjalo vacío para no poner meta.';
  }
  return null;
}
