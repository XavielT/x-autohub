import { ProductModel, ProductVariantModel } from '../models/product.model';
import { Purchase } from '../models/purchase.model';

/** Una pieza (o una opción) que conviene reponer. */
export interface RestockItem {
  partId: number;
  variantId: number | null;
  name: string;
  /** Lo que hay hoy en el inventario. */
  stock: number;
  /** Lo que ya está pedido a proveedores y todavía no llega (compras `pedida`). */
  onOrder: number;
  /** Cuántas unidades pedir para quedar al doble del mínimo. Al menos 1. */
  suggested: number;
  /** El costo unitario de la compra más reciente de esta pieza; `null` si nunca se compró. */
  lastCost: number | null;
}

/** Cantidad de la que se parte si nadie la ha cambiado. */
export const DEFAULT_RESTOCK_MINIMUM = 3;

const sameLine = (item: { partId?: number | null; variantId?: number | null }, partId: number, variantId: number | null): boolean =>
  item.partId === partId && (item.variantId ?? null) === variantId;

/**
 * Qué reponer: las piezas de inventario propio activas (y cada opción activa de las que tienen opciones) cuyo stock más lo ya
 * pedido no pasa del mínimo. Una compra `pedida` cuenta como "ya pedido"; una cancelada o recibida, no (la recibida ya está en
 * el stock). Ordenado de lo más urgente (menos stock) a lo menos. No guarda nada: es una foto de hoy.
 */
export function restockList(
  products: readonly ProductModel[],
  variants: readonly ProductVariantModel[],
  purchases: readonly Purchase[],
  minimum: number,
): RestockItem[] {
  const min = Math.max(0, Math.floor(minimum));
  const pending = purchases.filter((p) => p.status === 'pedida');
  const newestFirst = [...purchases].sort((a, b) => b.date.localeCompare(a.date) || +b.createdAt - +a.createdAt);

  const build = (partId: number, variantId: number | null, name: string, stock: number): RestockItem | null => {
    const onOrder = pending.reduce((sum, p) => sum + p.items.filter((i) => sameLine(i, partId, variantId)).reduce((s, i) => s + i.quantity, 0), 0);
    if (stock + onOrder > min) return null;
    const lastLine = newestFirst.flatMap((p) => p.items).find((i) => sameLine(i, partId, variantId));
    return {
      partId,
      variantId,
      name,
      stock,
      onOrder,
      suggested: Math.max(1, min * 2 - stock - onOrder),
      lastCost: lastLine ? lastLine.unitCost : null,
    };
  };

  const rows: RestockItem[] = [];
  for (const p of products) {
    if (p.isActive === false || p.isTest || p.fulfillment !== 'stock') continue;
    if (p.hasVariants) {
      for (const v of variants.filter((x) => x.productId === p.id && x.isActive)) {
        const row = build(p.id, v.id, `${p.name} (${v.name})`, v.stock);
        if (row) rows.push(row);
      }
    } else {
      const row = build(p.id, null, p.name, p.stock);
      if (row) rows.push(row);
    }
  }
  return rows.sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, 'es'));
}
