import { PaymentMethod } from './business-document.model';

/** En qué se gastó. Las mismas categorías que el `check` de `business_expenses` (0070). */
export type ExpenseCategory =
  | 'repuestos'
  | 'herramientas'
  | 'alquiler'
  | 'servicios'
  | 'nomina'
  | 'transporte'
  | 'marketing'
  | 'impuestos'
  | 'comisiones'
  | 'otros';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'repuestos',
  'herramientas',
  'alquiler',
  'servicios',
  'nomina',
  'transporte',
  'marketing',
  'impuestos',
  'comisiones',
  'otros',
];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  repuestos: 'Repuestos y mercancía',
  herramientas: 'Herramientas y equipo',
  alquiler: 'Alquiler del local',
  servicios: 'Luz, agua, internet y teléfono',
  nomina: 'Nómina y comisiones del personal',
  transporte: 'Transporte y combustible',
  marketing: 'Publicidad y marketing',
  impuestos: 'Impuestos y permisos',
  comisiones: 'Comisiones bancarias',
  otros: 'Otros',
};

/** Un gasto guardado. */
export interface BusinessExpense {
  id: string;
  /** `YYYY-MM-DD`. */
  date: string;
  amount: number;
  category: ExpenseCategory;
  /** A quién se le pagó. */
  vendor: string;
  method: PaymentMethod;
  /** El número de la factura del proveedor, por ejemplo. */
  note: string;
  /** La plantilla de gasto fijo de la que salió (0071). Nulo si se anotó a mano. */
  recurringId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Un gasto mientras se edita. `id` nulo = uno nuevo. `recurringId` solo importa al crearlo (al editar, el vínculo con su
 * plantilla no cambia).
 */
export type ExpenseDraft = Omit<BusinessExpense, 'id' | 'createdAt' | 'updatedAt' | 'recurringId'> & {
  id: string | null;
  recurringId?: string | null;
};

/** Una plantilla de gasto fijo: se repite cada mes el `dayOfMonth` (1 a 28). Tabla `recurring_expenses`, migración 0071. */
export interface RecurringExpense {
  id: string;
  name: string;
  amount: number;
  category: ExpenseCategory;
  vendor: string;
  method: PaymentMethod;
  dayOfMonth: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Una plantilla mientras se edita. `id` nulo = una nueva. */
export type RecurringDraft = Omit<RecurringExpense, 'id' | 'createdAt' | 'updatedAt'> & { id: string | null };

/** La clave de una meta: la de cobros del mes, o el presupuesto mensual de una categoría de gasto. Tabla `finance_targets`, 0072. */
export type FinanceTargetKey = 'income' | ExpenseCategory;

export const FINANCE_TARGET_KEYS: readonly FinanceTargetKey[] = ['income', ...EXPENSE_CATEGORIES];

/** Las metas puestas: lo que no está aquí no tiene meta. */
export type FinanceTargets = Partial<Record<FinanceTargetKey, number>>;
