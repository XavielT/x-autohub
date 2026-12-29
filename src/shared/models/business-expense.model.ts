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
  createdAt: Date;
  updatedAt: Date;
}

/** Un gasto mientras se edita. `id` nulo = uno nuevo. */
export type ExpenseDraft = Omit<BusinessExpense, 'id' | 'createdAt' | 'updatedAt'> & { id: string | null };
