import { AdminOrderModel } from '../models/admin-order.model';
import { StockValueRow } from './stock-value';
import { addDaysIso } from './document-totals';
import { isSale, saleDate } from './sales-report';

/** Días sin venderse a partir de los cuales una pieza con existencias se considera sin movimiento. */
export const SLOW_STOCK_DAYS = 90;

/** Una pieza con existencias que no se ha vendido en un buen rato. */
export interface SlowStockRow {
  partId: number;
  name: string;
  units: number;
  /** Dinero parado: a costo si se conoce, si no, a precio de venta (`atCost` lo dice). */
  tiedUp: number;
  atCost: boolean;
  /** La fecha (`YYYY-MM-DD`) de la última venta, o `null` si nunca se ha vendido en lo que hay de pedidos. */
  lastSale: string | null;
}

/**
 * Las piezas con existencias sin ventas en los últimos `days` días: lo que está parado. Una venta es un pedido con el pago
 * confirmado (`isSale`); la fecha es la de `saleDate`. Una pieza que nunca se vendió entra con `lastSale: null` (puede ser
 * nueva en el inventario: el sistema no sabe desde cuándo se tiene). Sale lo que más dinero tiene parado primero. No guarda nada.
 */
export function slowStock(rows: readonly StockValueRow[], orders: readonly AdminOrderModel[], today: string, days = SLOW_STOCK_DAYS): SlowStockRow[] {
  const last = new Map<number, string>();
  for (const order of orders) {
    if (!isSale(order)) continue;
    const date = saleDate(order);
    for (const line of order.items) {
      if (line.partId == null) continue;
      const prev = last.get(line.partId);
      if (prev === undefined || date > prev) last.set(line.partId, date);
    }
  }

  const since = addDaysIso(today, -Math.max(1, Math.floor(days)));
  return rows
    .map((r): SlowStockRow => ({
      partId: r.partId,
      name: r.name,
      units: r.units,
      tiedUp: r.costValue ?? r.retailValue,
      atCost: r.costValue !== null,
      lastSale: last.get(r.partId) ?? null,
    }))
    .filter((r) => r.lastSale === null || r.lastSale < since)
    .sort((a, b) => b.tiedUp - a.tiedUp || a.name.localeCompare(b.name, 'es'));
}
