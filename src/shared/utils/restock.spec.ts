import { ProductModel, ProductVariantModel } from '../models/product.model';
import { Purchase } from '../models/purchase.model';
import { minimumRows, restockList } from './restock';

const product = (over: Partial<ProductModel>): ProductModel => ({ id: 1, name: 'Pastillas', stock: 1, fulfillment: 'stock', hasVariants: false, isActive: true, ...over }) as ProductModel;
const variant = (over: Partial<ProductVariantModel>): ProductVariantModel => ({ id: 10, productId: 2, name: 'Negro', stock: 0, isActive: true, sortOrder: 0, ...over }) as ProductVariantModel;
const purchase = (over: Partial<Purchase>): Purchase =>
  ({ id: 'p', supplierId: 's', date: '2026-12-01', reference: '', items: [], total: 0, status: 'pedida', expenseId: null, stockReceivedAt: null, note: '', createdAt: new Date(2026, 11, 1), updatedAt: new Date(), ...over }) as Purchase;

describe('restockList', () => {
  it('lista lo que está en el mínimo o por debajo, lo más urgente primero', () => {
    const rows = restockList([product({ id: 1, name: 'B', stock: 2 }), product({ id: 2, name: 'A', stock: 0 }), product({ id: 3, name: 'C', stock: 9 })], [], [], 3);
    expect(rows.map((r) => r.name)).toEqual(['A', 'B']);
    expect(rows[0].suggested).toBe(6);
    expect(rows[1].suggested).toBe(4);
  });

  it('descuenta lo que ya está pedido y no cuenta lo recibido ni cancelado', () => {
    const items = [{ description: 'x', quantity: 5, unitCost: 80, partId: 1 }];
    const pedida = restockList([product({ stock: 0 })], [], [purchase({ items })], 3);
    expect(pedida).toEqual([]);
    const recibida = restockList([product({ stock: 0 })], [], [purchase({ items, status: 'recibida' }), purchase({ id: 'q', items, status: 'cancelada' })], 3);
    expect(recibida).toHaveLength(1);
    expect(recibida[0].onOrder).toBe(0);
    expect(recibida[0].lastCost).toBe(80);
  });

  it('una pedida a medias sigue apareciendo con lo que falta', () => {
    const rows = restockList([product({ stock: 0 })], [], [purchase({ items: [{ description: 'x', quantity: 2, unitCost: 1, partId: 1 }] })], 3);
    expect(rows[0]).toMatchObject({ onOrder: 2, suggested: 4 });
  });

  it('con opciones lista cada opción activa, no el producto', () => {
    const rows = restockList(
      [product({ id: 2, name: 'Alfombra', hasVariants: true, stock: 1 })],
      [variant({ id: 10, name: 'Negro', stock: 0 }), variant({ id: 11, name: 'Gris', stock: 8 }), variant({ id: 12, name: 'Beige', stock: 0, isActive: false })],
      [],
      3,
    );
    expect(rows.map((r) => [r.name, r.variantId])).toEqual([['Alfombra (Negro)', 10]]);
  });

  it('ignora lo de prueba, lo apagado y lo que se hace por encargo', () => {
    const rows = restockList([product({ id: 1, isTest: true }), product({ id: 2, isActive: false }), product({ id: 3, fulfillment: 'on_order' })], [], [], 3);
    expect(rows).toEqual([]);
  });

  it('toma el costo de la compra más reciente que la incluyó', () => {
    const old = purchase({ id: 'a', date: '2026-10-01', status: 'recibida', items: [{ description: 'x', quantity: 1, unitCost: 50, partId: 1 }] });
    const recent = purchase({ id: 'b', date: '2026-12-01', status: 'recibida', items: [{ description: 'x', quantity: 1, unitCost: 70, partId: 1 }] });
    expect(restockList([product({ stock: 0 })], [], [old, recent], 3)[0].lastCost).toBe(70);
    expect(restockList([product({ stock: 0 })], [], [], 3)[0].lastCost).toBeNull();
  });
});

describe('restockList con mínimo propio', () => {
  it('una pieza con mínimo propio se mide con el suyo y no con el general', () => {
    const rows = restockList([product({ id: 1, name: 'Filtro', stock: 8 }), product({ id: 2, name: 'Parachoques', stock: 8 })], [], [], 3, [{ partId: 1, variantId: null, minimum: 10 }]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Filtro', minimum: 10, ownMinimum: true, suggested: 12 });
  });

  it('un mínimo propio más bajo que el general la deja fuera aunque el general la listaría', () => {
    const rows = restockList([product({ id: 1, stock: 2 })], [], [], 3, [{ partId: 1, variantId: null, minimum: 0 }]);
    expect(rows).toEqual([]);
  });

  it('con opciones el mínimo es de la opción, no del producto', () => {
    const rows = restockList(
      [product({ id: 2, name: 'Alfombra', hasVariants: true })],
      [variant({ id: 10, name: 'Negro', stock: 4 }), variant({ id: 11, name: 'Gris', stock: 4 })],
      [],
      3,
      [{ partId: 2, variantId: 10, minimum: 6 }],
    );
    expect(rows.map((r) => [r.name, r.ownMinimum])).toEqual([['Alfombra (Negro)', true]]);
  });
});

describe('minimumRows', () => {
  it('lista todas las piezas de inventario propio por nombre, con su mínimo propio o nada', () => {
    const rows = minimumRows(
      [product({ id: 1, name: 'Zeta', stock: 5 }), product({ id: 2, name: 'Alfa', stock: 1 }), product({ id: 3, name: 'Servicio', fulfillment: 'on_request' as never })],
      [],
      [{ partId: 1, variantId: null, minimum: 7 }],
    );
    expect(rows.map((r) => [r.name, r.own])).toEqual([['Alfa', null], ['Zeta', 7]]);
  });
});
