import { AdminOrderModel } from '../models/admin-order.model';
import { Purchase } from '../models/purchase.model';
import { isSale, lastCosts, saleDate } from './sales-report';
import { round2 } from './document-totals';

/** El costo estimado de la mercancía de una venta de la tienda, el día de la venta. */
export interface GoodsSale {
  /** `YYYY-MM-DD`: el día de la venta (el mismo que usa Finanzas para el ingreso). */
  date: string;
  code: string;
  customer: string;
  /** Unidades vendidas por su último costo de compra, solo las que tienen costo conocido. */
  cost: number;
  units: number;
  /** Cuántas de esas unidades tienen costo conocido. */
  costedUnits: number;
}

/**
 * Lo necesario para medir la utilidad con el costo de la mercancía vendida en vez de las compras de inventario:
 * el costo estimado de cada venta y qué gastos son compras de mercancía (para no contarlos dos veces).
 */
export interface GoodsCost {
  sales: GoodsSale[];
  /** Los gastos que son el pago de una compra de inventario (con piezas enlazadas): su dinero ya está en el costo de lo vendido. */
  excludeExpenseIds: ReadonlySet<string>;
}

/**
 * El costo de la mercancía vendida por la tienda y las compras de inventario que ya cubre. Es una **estimación**: usa el último
 * costo de compra de cada pieza (`lastCosts()`), y una pieza que nunca se compró no tiene costo (no se inventa: baja la cobertura).
 * No incluye lo que el taller usa en sus trabajos: solo lo que sale por pedidos de la tienda.
 */
export function goodsCost(orders: readonly AdminOrderModel[], purchases: readonly Purchase[]): GoodsCost {
  const costs = lastCosts(purchases);

  const sales: GoodsSale[] = orders
    .filter((o) => isSale(o))
    .map((o) => {
      let cost = 0;
      let units = 0;
      let costedUnits = 0;
      for (const line of o.items) {
        units += line.quantity;
        const unit = line.partId != null ? costs.get(line.partId) : undefined;
        if (unit === undefined) continue;
        costedUnits += line.quantity;
        cost += unit * line.quantity;
      }
      return { date: saleDate(o), code: `Pedido #${o.orderNumber}`, customer: o.fullName || 'Sin nombre', cost: round2(cost), units, costedUnits };
    });

  const excludeExpenseIds = new Set<string>();
  for (const p of purchases) {
    if (p.status === 'cancelada' || !p.expenseId) continue;
    if (p.items.some((i) => i.partId)) excludeExpenseIds.add(p.expenseId);
  }

  return { sales, excludeExpenseIds };
}
