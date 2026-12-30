import { ProductModel, ProductVariantModel } from '../models/product.model';
import { Purchase } from '../models/purchase.model';
import { round2 } from './document-totals';
import { lastCosts } from './sales-report';

/** Una pieza con existencias y lo que vale lo que hay de ella. */
export interface StockValueRow {
  partId: number;
  name: string;
  units: number;
  /** Costo unitario de la compra más reciente; `null` si nunca se compró (no se inventa). */
  unitCost: number | null;
  /** Unidades por costo; `null` sin costo conocido. */
  costValue: number | null;
  /** Unidades por precio de venta actual. */
  retailValue: number;
}

export interface StockValue {
  rows: StockValueRow[];
  units: number;
  /** Lo invertido en lo que hay, solo de las piezas con costo conocido. */
  costValue: number;
  /** Lo que valdría todo lo que hay al precio de venta actual. */
  retailValue: number;
  /** Unidades y piezas cuyo costo no se conoce: no están en `costValue`. */
  unitsWithoutCost: number;
  partsWithoutCost: number;
}

/**
 * Cuánto dinero hay parado en el inventario propio: existencias por el último costo de compra conocido, y por el precio de venta.
 * Solo piezas de inventario propio, que no son de prueba y que tienen existencias (con opciones, las de las opciones activas).
 * Es una foto de hoy: no guarda nada. El costo sale de las compras (`lastCosts`), que no se cancelaron.
 */
export function stockValue(products: readonly ProductModel[], variants: readonly ProductVariantModel[], purchases: readonly Purchase[]): StockValue {
  const costs = lastCosts(purchases);
  const rows: StockValueRow[] = [];

  for (const p of products) {
    if (p.isTest || p.fulfillment !== 'stock') continue;
    const units = p.hasVariants
      ? variants.filter((v) => v.productId === p.id && v.isActive).reduce((sum, v) => sum + Math.max(0, v.stock), 0)
      : Math.max(0, p.stock);
    if (units <= 0) continue;
    const unitCost = costs.get(p.id) ?? null;
    rows.push({
      partId: p.id,
      name: p.name,
      units,
      unitCost,
      costValue: unitCost === null ? null : round2(units * unitCost),
      retailValue: round2(units * p.price),
    });
  }

  // Primero las que tienen costo (de más a menos dinero parado); al final las que aún no se sabe cuánto costaron.
  rows.sort((a, b) => Number(a.costValue === null) - Number(b.costValue === null) || (b.costValue ?? b.retailValue) - (a.costValue ?? a.retailValue) || a.name.localeCompare(b.name, 'es'));
  const unknown = rows.filter((r) => r.unitCost === null);
  return {
    rows,
    units: rows.reduce((s, r) => s + r.units, 0),
    costValue: round2(rows.reduce((s, r) => s + (r.costValue ?? 0), 0)),
    retailValue: round2(rows.reduce((s, r) => s + r.retailValue, 0)),
    unitsWithoutCost: unknown.reduce((s, r) => s + r.units, 0),
    partsWithoutCost: unknown.length,
  };
}
