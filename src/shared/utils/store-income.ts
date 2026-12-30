import { AdminOrderModel } from '../models/admin-order.model';
import { isSale, saleDate } from './sales-report';
import { round2 } from './document-totals';

/** Una venta de la tienda en línea vista como dinero que entró (para Finanzas). */
export interface StoreSale {
  /** `YYYY-MM-DD`: el día en que se confirmó el pago (o, si no consta, el del pedido). */
  date: string;
  amount: number;
  code: string;
  customer: string;
}

/**
 * Los pedidos que ya son dinero: con el pago confirmado (`isSale`), por lo que pagó el cliente (`total`: ya trae descuento y envío).
 * Un pedido sin pagar o cancelado no entra. La fecha es la de la venta, igual que en Ventas.
 */
export function storeSales(orders: readonly AdminOrderModel[]): StoreSale[] {
  return orders
    .filter((o) => isSale(o) && o.total > 0)
    .map((o) => ({ date: saleDate(o), amount: round2(o.total), code: `Pedido #${o.orderNumber}`, customer: o.fullName || 'Sin nombre' }));
}
