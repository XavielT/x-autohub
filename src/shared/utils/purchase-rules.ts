import { Purchase, PurchaseDraft, PurchaseItem, SupplierDraft } from '../models/purchase.model';
import { round2 } from './document-totals';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** El total de las líneas, igual que lo calcula la base (`purchases_prepare`, 0073): cantidad por costo, redondeado por línea. */
export function purchaseTotal(items: readonly PurchaseItem[]): number {
  return round2(items.reduce((sum, i) => sum + round2(i.quantity * i.unitCost), 0));
}

/** Las líneas con nombre; una línea en blanco (la que queda al abrir el formulario) no cuenta. */
export function filledItems(items: readonly PurchaseItem[]): PurchaseItem[] {
  return items.filter((i) => i.description.trim() !== '' || i.unitCost > 0);
}

/** Lo que falta para guardar una compra, o `null`. La base vuelve a exigirlo (0073). */
export function validatePurchaseDraft(draft: PurchaseDraft): string | null {
  if (!draft.supplierId) return 'Elige el proveedor.';
  if (!ISO_DATE.test(draft.date) || Number.isNaN(Date.parse(draft.date))) return 'Elige la fecha de la compra.';
  for (const item of filledItems(draft.items)) {
    if (item.description.trim() === '') return 'Cada línea necesita una descripción.';
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) return 'La cantidad de cada línea tiene que ser mayor que cero.';
    if (!Number.isFinite(item.unitCost) || item.unitCost < 0) return 'El costo de una línea no puede ser negativo.';
    if (item.partId && !Number.isInteger(item.quantity)) return 'Una línea con producto lleva una cantidad entera: el stock se cuenta en unidades.';
  }
  return null;
}

export function validateSupplierDraft(draft: SupplierDraft): string | null {
  return draft.name.trim() === '' ? 'Escribe el nombre del proveedor.' : null;
}

/** ¿Se puede pagar? Falta por pagar, no está cancelada y tiene monto. */
export function isPayable(purchase: Pick<Purchase, 'expenseId' | 'status' | 'total'>): boolean {
  return purchase.expenseId === null && purchase.status !== 'cancelada' && purchase.total > 0;
}

/** Lo que se le debe a los proveedores: compras no canceladas, sin pagar. */
export function payableTotal(purchases: readonly Purchase[]): number {
  return round2(purchases.filter((p) => p.expenseId === null && p.status !== 'cancelada').reduce((sum, p) => sum + p.total, 0));
}

/** Las unidades que sumaría recibir la compra: las líneas enlazadas a un producto de la tienda (0074). */
export function stockUnits(items: readonly PurchaseItem[]): number {
  return items.filter((i) => !!i.partId).reduce((sum, i) => sum + i.quantity, 0);
}

/** ¿Se puede recibir? Está pedida y su stock no se ha tocado. */
export function isReceivable(purchase: Pick<Purchase, 'status' | 'stockReceivedAt'>): boolean {
  return purchase.status === 'pedida' && purchase.stockReceivedAt === null;
}
