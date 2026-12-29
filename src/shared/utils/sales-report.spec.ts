import { AdminOrderModel } from '../models/admin-order.model';
import { Purchase } from '../models/purchase.model';
import { awaitingPayment, isSale, lastCosts, marginEstimate, salesSummary, saleDate, topProducts, unpaidOrders, unpaidReminderLink, unpaidReminderMessage } from './sales-report';

const order = (over: Partial<AdminOrderModel>): AdminOrderModel =>
  ({
    id: 'o', orderNumber: 1, status: 'paid', subtotal: 1000, shippingPrice: 200, discount: 100, total: 1100, createdAt: new Date(2026, 11, 10, 12), paymentConfirmedAt: null,
    items: [{ id: 1, name: 'Pastillas', unitPrice: 500, quantity: 2, partId: 7 }], ...over,
  }) as AdminOrderModel;
const purchase = (over: Partial<Purchase>): Purchase =>
  ({ id: 'p', supplierId: 's', date: '2026-12-01', reference: '', items: [], total: 0, status: 'recibida', expenseId: null, stockReceivedAt: null, note: '', createdAt: new Date(2026, 11, 1), updatedAt: new Date(), ...over }) as Purchase;
const DEC = { from: '2026-12-01', to: '2026-12-31' };

describe('sales-report', () => {
  it('solo es venta desde que el pago se confirmó', () => {
    for (const s of ['paid', 'preparing', 'shipped', 'ready_for_pickup', 'delivered'] as const) expect(isSale({ status: s })).toBe(true);
    for (const s of ['pending', 'awaiting_payment', 'cancelled'] as const) expect(isSale({ status: s })).toBe(false);
  });

  it('la fecha de la venta es la del pago confirmado, o la del pedido si no consta', () => {
    expect(saleDate(order({}))).toBe('2026-12-10');
    expect(saleDate(order({ paymentConfirmedAt: new Date(2026, 11, 12, 9) }))).toBe('2026-12-12');
  });

  it('resume ingresos, descuentos, envío y ticket promedio del período', () => {
    const s = salesSummary([order({}), order({ id: 'b', total: 2100, subtotal: 2000, discount: 100 }), order({ id: 'c', status: 'cancelled' }), order({ id: 'd', createdAt: new Date(2026, 10, 1) })], DEC);
    expect(s).toEqual({ orders: 2, revenue: 3200, products: 3000, discounts: 200, shipping: 400, averageTicket: 1600 });
    expect(salesSummary([], DEC).averageTicket).toBe(0);
  });

  it('lo que espera pago se cuenta aparte', () => {
    expect(awaitingPayment([order({ status: 'awaiting_payment', total: 300 }), order({ status: 'pending', total: 200 }), order({})])).toEqual({ count: 2, total: 500 });
  });

  it('lo más vendido agrupa por producto y ordena por ingreso', () => {
    const rows = topProducts(
      [order({}), order({ id: 'b', items: [{ id: 2, name: 'Pastillas', unitPrice: 500, quantity: 1, partId: 7 }, { id: 3, name: 'Filtro', unitPrice: 2000, quantity: 1, partId: 9 }] })],
      DEC,
      new Map([[7, 300]]),
    );
    expect(rows.map((r) => [r.name, r.units, r.revenue, r.unitCost])).toEqual([['Filtro', 1, 2000, null], ['Pastillas', 3, 1500, 300]]);
    expect(topProducts([order({})], DEC, new Map(), 0)).toEqual([]);
  });

  it('el último costo sale de la compra más reciente que no está cancelada', () => {
    const costs = lastCosts([
      purchase({ id: 'a', date: '2026-10-01', items: [{ description: 'x', quantity: 1, unitCost: 50, partId: 7 }] }),
      purchase({ id: 'b', date: '2026-12-01', items: [{ description: 'x', quantity: 1, unitCost: 70, partId: 7 }] }),
      purchase({ id: 'c', date: '2026-12-20', status: 'cancelada', items: [{ description: 'x', quantity: 1, unitCost: 999, partId: 7 }] }),
    ]);
    expect(costs.get(7)).toBe(70);
  });

  it('el margen estimado solo cuenta lo que tiene costo y dice cuánto cubre', () => {
    const m = marginEstimate([
      { key: 'p7', partId: 7, name: 'A', units: 3, revenue: 1500, unitCost: 300 },
      { key: 'p9', partId: 9, name: 'B', units: 1, revenue: 2000, unitCost: null },
    ]);
    expect(m).toEqual({ profit: 600, coverage: 0.75 });
    expect(marginEstimate([])).toEqual({ profit: 0, coverage: 0 });
  });

  it('los pedidos sin pagar salen del más viejo al más nuevo, con sus días', () => {
    const rows = unpaidOrders(
      [
        order({ id: 'a', orderNumber: 2, status: 'awaiting_payment', createdAt: new Date(2026, 11, 28, 23, 0) }),
        order({ id: 'b', orderNumber: 1, status: 'pending', createdAt: new Date(2026, 11, 20, 8, 0) }),
        order({ id: 'c', orderNumber: 3, status: 'paid' }),
        order({ id: 'd', orderNumber: 4, status: 'cancelled' }),
      ],
      '2026-12-29',
    );
    expect(rows.map((r) => [r.order.id, r.days])).toEqual([['b', 9], ['a', 1]]);
    expect(unpaidOrders([order({ status: 'awaiting_payment', createdAt: new Date(2027, 0, 5) })], '2026-12-29')[0].days).toBe(0);
  });

  it('el recordatorio nombra el pedido, el monto y el enlace; sin teléfono no hay enlace', () => {
    const o = { fullName: 'María Pérez', orderNumber: 1042, total: 2450, contactPhone: '8095550134' };
    const msg = unpaidReminderMessage(o, 'X AutoHub', 'https://xautohubrd.com/pedido/abc');
    expect(msg).toContain('Hola María');
    expect(msg).toContain('#1042');
    expect(msg).toContain('2,450.00');
    expect(msg).toContain('https://xautohubrd.com/pedido/abc');
    expect(unpaidReminderLink(o, 'X AutoHub', '')).toContain('wa.me/18095550134');
    expect(unpaidReminderLink({ ...o, contactPhone: undefined }, 'X AutoHub', '')).toBe('');
  });
});
