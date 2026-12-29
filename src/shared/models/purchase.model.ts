/** Un proveedor al que se le compra. Tabla `suppliers`, migración 0073. */
export interface Supplier {
  id: string;
  name: string;
  phone: string;
  rnc: string;
  note: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupplierDraft {
  id: string | null;
  name: string;
  phone: string;
  rnc: string;
  note: string;
  isActive: boolean;
}

export type PurchaseStatus = 'pedida' | 'recibida' | 'cancelada';

export const PURCHASE_STATUSES: readonly PurchaseStatus[] = ['pedida', 'recibida', 'cancelada'];

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  pedida: 'Pedida',
  recibida: 'Recibida',
  cancelada: 'Cancelada',
};

/** Una línea de una compra: lo que se pidió y a cuánto. */
export interface PurchaseItem {
  description: string;
  quantity: number;
  unitCost: number;
}

/** Una compra a un proveedor. Tabla `purchases`, migración 0073. */
export interface Purchase {
  id: string;
  supplierId: string;
  /** `YYYY-MM-DD`. */
  date: string;
  reference: string;
  items: PurchaseItem[];
  /** Lo calcula la base. */
  total: number;
  status: PurchaseStatus;
  /** El gasto en que quedó pagada; `null` si falta por pagar. */
  expenseId: string | null;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PurchaseDraft {
  id: string | null;
  supplierId: string;
  date: string;
  reference: string;
  items: PurchaseItem[];
  status: PurchaseStatus;
  note: string;
}
