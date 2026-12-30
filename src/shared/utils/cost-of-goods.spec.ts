import { AdminOrderModel } from '../models/admin-order.model';
import { Purchase } from '../models/purchase.model';
import { goodsCost } from './cost-of-goods';

const order = (over: Partial<AdminOrderModel>): AdminOrderModel =>
  ({
    id: 'o', orderNumber: 7, fullName: 'Ana', status: 'delivered', total: 1000, createdAt: new Date(2026, 11, 2), paymentConfirmedAt: new Date(2026, 11, 4),
    items: [{ name: 'Filtro', partId: 1, quantity: 2, unitPrice: 300 }, { name: 'Sin costo', partId: 9, quantity: 1, unitPrice: 400 }],
    ...over,
  }) as unknown as AdminOrderModel;

const purchase = (over: Partial<Purchase>): Purchase =>
  ({ id: 'p', supplierId: 's', date: '2026-11-20', reference: '', items: [{ description: 'Filtro', quantity: 10, unitCost: 120, partId: 1 }], total: 1200, status: 'recibida', expenseId: 'e1', stockReceivedAt: null, note: '', createdAt: new Date(2026, 10, 20), updatedAt: new Date(), ...over }) as Purchase;

describe('goodsCost', () => {
  it('estima el costo de cada venta con el último costo de compra y dice cuántas unidades tienen costo', () => {
    const { sales } = goodsCost([order({})], [purchase({})]);
    expect(sales).toEqual([{ date: '2026-12-04', code: 'Pedido #7', customer: 'Ana', cost: 240, units: 3, costedUnits: 2 }]);
  });

  it('un pedido sin pagar o cancelado no cuenta', () => {
    expect(goodsCost([order({ status: 'awaiting_payment' }), order({ status: 'cancelled' })], [purchase({})]).sales).toEqual([]);
  });

  it('las compras de inventario pagadas son las que ya cubre el costo de lo vendido; las canceladas, sin piezas o sin pagar, no', () => {
    const { excludeExpenseIds } = goodsCost([], [
      purchase({ id: 'a', expenseId: 'e1' }),
      purchase({ id: 'b', expenseId: 'e2', status: 'cancelada' }),
      purchase({ id: 'c', expenseId: 'e3', items: [{ description: 'Flete', quantity: 1, unitCost: 50 }] }),
      purchase({ id: 'd', expenseId: null }),
    ]);
    expect([...excludeExpenseIds]).toEqual(['e1']);
  });
});
