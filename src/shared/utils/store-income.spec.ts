import { AdminOrderModel } from '../models/admin-order.model';
import { storeSales } from './store-income';

const order = (over: Partial<AdminOrderModel>): AdminOrderModel =>
  ({ id: 'o', orderNumber: 5, fullName: 'Ana', status: 'delivered', total: 1500.5, createdAt: new Date(2026, 11, 2), paymentConfirmedAt: new Date(2026, 11, 4), items: [], ...over }) as AdminOrderModel;

describe('storeSales', () => {
  it('cuenta lo que ya se pagó, el día en que se confirmó el pago, por lo que pagó el cliente', () => {
    expect(storeSales([order({})])).toEqual([{ date: '2026-12-04', amount: 1500.5, code: 'Pedido #5', customer: 'Ana' }]);
  });

  it('un pedido sin pagar, pendiente, cancelado o en cero no entra', () => {
    const all = [order({ status: 'awaiting_payment' }), order({ status: 'pending' }), order({ status: 'cancelled' }), order({ total: 0 })];
    expect(storeSales(all)).toEqual([]);
  });

  it('sin fecha de pago usa la del pedido', () => {
    expect(storeSales([order({ paymentConfirmedAt: null as unknown as Date })])[0].date).toBe('2026-12-02');
  });
});
