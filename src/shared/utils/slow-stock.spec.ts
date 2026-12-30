import { AdminOrderModel } from '../models/admin-order.model';
import { slowStock } from './slow-stock';
import { StockValueRow } from './stock-value';

const row = (over: Partial<StockValueRow>): StockValueRow => ({ partId: 1, name: 'Pastillas', units: 4, unitCost: 100, costValue: 400, retailValue: 800, ...over });
const order = (partId: number, date: Date, status = 'delivered'): AdminOrderModel =>
  ({ id: 'o' + partId + +date, status, createdAt: date, paymentConfirmedAt: date, total: 1, items: [{ id: 1, name: 'x', unitPrice: 1, quantity: 1, partId }] }) as unknown as AdminOrderModel;

describe('slowStock', () => {
  const today = '2026-12-30';

  it('lista lo que no se vende hace más de 90 días o nunca, lo que más dinero tiene parado primero', () => {
    const rows = [row({ partId: 1, name: 'Vendida ayer' }), row({ partId: 2, name: 'Vieja', costValue: 900 }), row({ partId: 3, name: 'Nunca', costValue: null, retailValue: 5000 })];
    const orders = [order(1, new Date(2026, 11, 29)), order(2, new Date(2026, 8, 1))];
    const slow = slowStock(rows, orders, today);

    expect(slow.map((r) => r.name)).toEqual(['Nunca', 'Vieja']);
    expect(slow[0]).toMatchObject({ lastSale: null, tiedUp: 5000, atCost: false });
    expect(slow[1]).toMatchObject({ lastSale: '2026-09-01', tiedUp: 900, atCost: true });
  });

  it('un pedido sin pagar o cancelado no cuenta como venta, y una venta reciente saca a la pieza de la lista', () => {
    const rows = [row({ partId: 1 })];
    const reciente = new Date(2026, 11, 20);
    expect(slowStock(rows, [order(1, reciente, 'awaiting_payment'), order(1, reciente, 'cancelled')], today)).toHaveLength(1);
    expect(slowStock(rows, [order(1, reciente, 'paid')], today)).toEqual([]);
  });

  it('con otro plazo, el límite cambia', () => {
    const rows = [row({ partId: 1 })];
    const orders = [order(1, new Date(2026, 10, 15))];
    expect(slowStock(rows, orders, today, 90)).toEqual([]);
    expect(slowStock(rows, orders, today, 30)).toHaveLength(1);
  });
});
