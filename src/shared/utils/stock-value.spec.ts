import { ProductModel, ProductVariantModel } from '../models/product.model';
import { Purchase } from '../models/purchase.model';
import { stockValue } from './stock-value';

const product = (over: Partial<ProductModel>): ProductModel => ({ id: 1, name: 'Pastillas', stock: 4, price: 500, fulfillment: 'stock', hasVariants: false, isActive: true, ...over }) as ProductModel;
const variant = (over: Partial<ProductVariantModel>): ProductVariantModel => ({ id: 10, productId: 2, name: 'Negro', stock: 0, isActive: true, sortOrder: 0, ...over }) as ProductVariantModel;
const purchase = (over: Partial<Purchase>): Purchase =>
  ({ id: 'p', supplierId: 's', date: '2026-12-01', reference: '', items: [], total: 0, status: 'recibida', expenseId: null, stockReceivedAt: null, note: '', createdAt: new Date(2026, 11, 1), updatedAt: new Date(), ...over }) as Purchase;
const line = (partId: number, unitCost: number) => ({ description: 'x', quantity: 1, unitCost, partId });

describe('stockValue', () => {
  it('valora a costo y a precio de venta, y deja aparte lo que no tiene costo conocido', () => {
    const v = stockValue(
      [product({ id: 1, stock: 4, price: 500 }), product({ id: 2, name: 'Sin costo', stock: 2, price: 1000 })],
      [],
      [purchase({ items: [line(1, 300)] })],
    );
    expect(v.units).toBe(6);
    expect(v.costValue).toBe(1200);
    expect(v.retailValue).toBe(4000);
    expect(v.unitsWithoutCost).toBe(2);
    expect(v.partsWithoutCost).toBe(1);
    expect(v.rows.map((r) => r.name)).toEqual(['Pastillas', 'Sin costo']);
    expect(v.rows[1].costValue).toBeNull();
  });

  it('usa el costo de la compra más reciente y no cuenta las canceladas', () => {
    const v = stockValue(
      [product({ stock: 2 })],
      [],
      [
        purchase({ id: 'a', date: '2026-10-01', items: [line(1, 100)] }),
        purchase({ id: 'b', date: '2026-12-01', items: [line(1, 250)] }),
        purchase({ id: 'c', date: '2026-12-20', status: 'cancelada', items: [line(1, 9)] }),
      ],
    );
    expect(v.costValue).toBe(500);
  });

  it('con opciones suma solo las activas; ignora lo agotado, de prueba y lo que no es de inventario propio', () => {
    const v = stockValue(
      [
        product({ id: 2, hasVariants: true, stock: 99 }),
        product({ id: 3, stock: 0 }),
        product({ id: 4, stock: 5, isTest: true }),
        product({ id: 5, stock: 5, fulfillment: 'order' as ProductModel['fulfillment'] }),
      ],
      [variant({ id: 10, stock: 3 }), variant({ id: 11, stock: 2 }), variant({ id: 12, stock: 50, isActive: false })],
      [],
    );
    expect(v.units).toBe(5);
    expect(v.rows).toHaveLength(1);
  });
});
