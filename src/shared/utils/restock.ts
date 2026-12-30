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
  /** El mínimo con el que se midió esta pieza: el suyo, o el general. */
  minimum: number;
  /** `true` si el mínimo es propio de esta pieza y no el general. */
  ownMinimum: boolean;
  /** Cuántas unidades pedir para quedar al doble del mínimo. Al menos 1. */
  suggested: number;
  /** El costo unitario de la compra más reciente de esta pieza; `null` si nunca se compró. */
  lastCost: number | null;
}

/** El mínimo propio de una pieza (o de una opción, si `variantId` viene): manda sobre el general. */
export interface StockMinimum {
  partId: number;
  variantId: number | null;
  minimum: number;
}

/** Cantidad de la que se parte si nadie la ha cambiado. */
export const DEFAULT_RESTOCK_MINIMUM = 3;

const sameLine = (item: { partId?: number | null; variantId?: number | null }, partId: number, variantId: number | null): boolean =>
  item.partId === partId && (item.variantId ?? null) === variantId;

/**
 * Qué reponer: las piezas de inventario propio activas (y cada opción activa de las que tienen opciones) cuyo stock más lo ya
 * pedido no pasa del mínimo. Una compra `pedida` cuenta como "ya pedido"; una cancelada o recibida, no (la recibida ya está en
 * el stock). Cada pieza se mide con su mínimo propio si lo tiene (`own`) y con el general si no. Ordenado de lo más urgente (menos stock) a lo menos. No guarda nada: es una foto de hoy.
 */
export function restockList(
  products: readonly ProductModel[],
  variants: readonly ProductVariantModel[],
  purchases: readonly Purchase[],
  minimum: number,
  own: readonly StockMinimum[] = [],
): RestockItem[] {
  const general = Math.max(0, Math.floor(minimum));
  const pending = purchases.filter((p) => p.status === 'pedida');
  const newestFirst = [...purchases].sort((a, b) => b.date.localeCompare(a.date) || +b.createdAt - +a.createdAt);

  const build = (partId: number, variantId: number | null, name: string, stock: number): RestockItem | null => {
    const onOrder = pending.reduce((sum, p) => sum + p.items.filter((i) => sameLine(i, partId, variantId)).reduce((s, i) => s + i.quantity, 0), 0);
    const mine = own.find((m) => sameLine(m, partId, variantId));
    const min = mine ? Math.max(0, Math.floor(mine.minimum)) : general;
    if (stock + onOrder > min) return null;
    const lastLine = newestFirst.flatMap((p) => p.items).find((i) => sameLine(i, partId, variantId));
    return {
      partId,
      variantId,
      name,
      stock,
      onOrder,
      minimum: min,
      ownMinimum: mine !== undefined,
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

/** Una pieza (u opción) y el mínimo propio que tiene, para editarlo. */
export interface MinimumRow {
  partId: number;
  variantId: number | null;
  name: string;
  stock: number;
  /** El mínimo propio, o `null` si vale el general. */
  own: number | null;
}

/** Todas las piezas de inventario propio activas (cada opción activa de las que tienen opciones) con su mínimo propio, por nombre. */
export function minimumRows(products: readonly ProductModel[], variants: readonly ProductVariantModel[], own: readonly StockMinimum[]): MinimumRow[] {
  const mineOf = (partId: number, variantId: number | null): number | null => own.find((m) => sameLine(m, partId, variantId))?.minimum ?? null;
  const rows: MinimumRow[] = [];
  for (const p of products) {
    if (p.isActive === false || p.isTest || p.fulfillment !== 'stock') continue;
    if (p.hasVariants) {
      for (const v of variants.filter((x) => x.productId === p.id && x.isActive)) {
        rows.push({ partId: p.id, variantId: v.id, name: `${p.name} (${v.name})`, stock: v.stock, own: mineOf(p.id, v.id) });
      }
    } else {
      rows.push({ partId: p.id, variantId: null, name: p.name, stock: p.stock, own: mineOf(p.id, null) });
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
