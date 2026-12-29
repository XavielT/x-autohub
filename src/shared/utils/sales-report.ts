import { AdminOrderModel } from '../models/admin-order.model';
import { Purchase } from '../models/purchase.model';
import { DateRange, inRange } from './finance-summary';
import { round2 } from './document-totals';
import { buildWaLink } from './whatsapp';

/** Un pedido cuenta como venta cuando su pago ya se confirmó: de "Pagado" en adelante. Cancelado y pendiente de pago no. */
const SOLD = new Set(['paid', 'preparing', 'shipped', 'ready_for_pickup', 'delivered']);
const UNPAID = new Set(['pending', 'awaiting_payment']);

export const isSale = (order: Pick<AdminOrderModel, 'status'>): boolean => SOLD.has(order.status);

const pad = (n: number): string => String(n).padStart(2, '0');

/** La fecha (`YYYY-MM-DD`, hora local) en que el pedido se volvió venta: cuando se confirmó el pago, o si no consta, cuando se hizo. */
export function saleDate(order: Pick<AdminOrderModel, 'paymentConfirmedAt' | 'createdAt'>): string {
  const d = order.paymentConfirmedAt ?? order.createdAt;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface SalesSummary {
  orders: number;
  /** Lo cobrado por esos pedidos: su total (con envío, menos descuentos). */
  revenue: number;
  /** Lo vendido en productos, sin envío ni descuentos. */
  products: number;
  discounts: number;
  shipping: number;
  averageTicket: number;
}

export function salesSummary(orders: readonly AdminOrderModel[], range: DateRange): SalesSummary {
  const sales = orders.filter((o) => isSale(o) && inRange(saleDate(o), range));
  const revenue = round2(sales.reduce((s, o) => s + o.total, 0));
  return {
    orders: sales.length,
    revenue,
    products: round2(sales.reduce((s, o) => s + o.subtotal, 0)),
    discounts: round2(sales.reduce((s, o) => s + o.discount, 0)),
    shipping: round2(sales.reduce((s, o) => s + o.shippingPrice, 0)),
    averageTicket: sales.length ? round2(revenue / sales.length) : 0,
  };
}

/** Pedidos que esperan el pago (hoy, sin importar el período): dinero que puede entrar. */
export function awaitingPayment(orders: readonly AdminOrderModel[]): { count: number; total: number } {
  const open = orders.filter((o) => UNPAID.has(o.status));
  return { count: open.length, total: round2(open.reduce((s, o) => s + o.total, 0)) };
}

export interface ProductSales {
  /** `partId` si la línea sale del catálogo; si no, el nombre. */
  key: string;
  partId: number | null;
  name: string;
  units: number;
  revenue: number;
  /** Costo unitario de la compra más reciente que la incluyó; `null` si nunca se compró. */
  unitCost: number | null;
}

/** El último costo unitario conocido de cada pieza (de la compra más reciente que la trae, sin importar la opción). */
export function lastCosts(purchases: readonly Purchase[]): Map<number, number> {
  const costs = new Map<number, number>();
  const newestFirst = [...purchases].sort((a, b) => b.date.localeCompare(a.date) || +b.createdAt - +a.createdAt);
  for (const p of newestFirst) {
    if (p.status === 'cancelada') continue;
    for (const i of p.items) if (i.partId && !costs.has(i.partId)) costs.set(i.partId, i.unitCost);
  }
  return costs;
}

/** Lo más vendido del período, por ingreso. */
export function topProducts(orders: readonly AdminOrderModel[], range: DateRange, costs: ReadonlyMap<number, number>, limit = 10): ProductSales[] {
  const byKey = new Map<string, ProductSales>();
  for (const order of orders) {
    if (!isSale(order) || !inRange(saleDate(order), range)) continue;
    for (const line of order.items) {
      const partId = line.partId ?? null;
      const key = partId !== null ? `p${partId}` : `n${line.name}`;
      const row = byKey.get(key) ?? { key, partId, name: line.name, units: 0, revenue: 0, unitCost: partId !== null ? (costs.get(partId) ?? null) : null };
      row.units += line.quantity;
      row.revenue = round2(row.revenue + line.unitPrice * line.quantity);
      byKey.set(key, row);
    }
  }
  return [...byKey.values()].sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name, 'es')).slice(0, Math.max(0, limit));
}

export interface MarginEstimate {
  /** Ingreso menos costo, solo de las unidades con costo conocido. */
  profit: number;
  /** De 0 a 1: qué parte de las unidades vendidas tiene costo conocido. */
  coverage: number;
}

/** Margen estimado de una lista de productos vendidos: usa el último costo de compra, así que es una aproximación. */
export function marginEstimate(products: readonly ProductSales[]): MarginEstimate {
  let units = 0;
  let known = 0;
  let profit = 0;
  for (const p of products) {
    units += p.units;
    if (p.unitCost !== null) {
      known += p.units;
      profit += p.revenue - p.units * p.unitCost;
    }
  }
  return { profit: round2(profit), coverage: units ? known / units : 0 };
}

export interface UnpaidOrder {
  order: AdminOrderModel;
  /** Días enteros desde que se hizo el pedido (0 si es de hoy). */
  days: number;
}

/** Los pedidos que esperan pago, el más viejo primero: a quién hay que escribirle antes. `today` es `YYYY-MM-DD`. */
export function unpaidOrders(orders: readonly AdminOrderModel[], today: string): UnpaidOrder[] {
  const [y, m, d] = today.split('-').map(Number);
  const startOfToday = new Date(y, m - 1, d).getTime();
  return orders
    .filter((o) => UNPAID.has(o.status))
    .map((order) => {
      const created = new Date(order.createdAt.getFullYear(), order.createdAt.getMonth(), order.createdAt.getDate()).getTime();
      return { order, days: Math.max(0, Math.round((startOfToday - created) / 86_400_000)) };
    })
    .sort((a, b) => b.days - a.days || a.order.orderNumber - b.order.orderNumber);
}

const money = (n: number): string => `RD$ ${n.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** El recordatorio para quien hizo un pedido y no ha pagado. `orderUrl` es `/pedido/:id`, donde puede subir el comprobante. */
export function unpaidReminderMessage(order: Pick<AdminOrderModel, 'fullName' | 'orderNumber' | 'total'>, businessName: string, orderUrl: string): string {
  const first = order.fullName.trim().split(/\s+/)[0] ?? '';
  const hello = first ? `Hola ${first}, ` : 'Hola, ';
  const link = orderUrl ? ` Aquí puedes ver los datos de pago y subir tu comprobante: ${orderUrl}` : '';
  return `${hello}te escribimos de ${businessName}. Tu pedido #${order.orderNumber} por ${money(order.total)} sigue esperando el pago.${link} Si tienes alguna duda, respóndenos por aquí. ¡Gracias!`;
}

/** Enlace a WhatsApp con el recordatorio de pago, o cadena vacía si el pedido no trae teléfono. */
export function unpaidReminderLink(order: Pick<AdminOrderModel, 'fullName' | 'orderNumber' | 'total' | 'contactPhone'>, businessName: string, orderUrl: string): string {
  return buildWaLink(order.contactPhone ?? '', unpaidReminderMessage(order, businessName, orderUrl));
}
