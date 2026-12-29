import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { BusinessExpenseService } from './business-expense.service';
import { PurchaseService } from './purchase.service';
import { SupplierService } from './supplier.service';
import { PurchaseDraft } from '../models/purchase.model';

describe('Proveedores y compras (modo simulado)', () => {
  let purchases: PurchaseService;
  let suppliers: SupplierService;
  let expenses: BusinessExpenseService;

  const draft = (supplierId: string, over: Partial<PurchaseDraft> = {}): PurchaseDraft => ({
    id: null,
    supplierId,
    date: '2026-12-10',
    reference: 'F-100',
    items: [
      { description: 'Pastillas', quantity: 2, unitCost: 1500.5 },
      { description: 'Filtro', quantity: 1, unitCost: 200 },
      { description: '', quantity: 1, unitCost: 0 },
    ],
    status: 'pedida',
    note: '',
    ...over,
  });

  async function supplier(name = 'Autopartes') {
    return firstValueFrom(suppliers.save({ id: null, name, phone: '', rnc: '', note: '', isActive: true }));
  }

  beforeEach(() => {
    localStorage.clear();
    purchases = TestBed.inject(PurchaseService);
    suppliers = TestBed.inject(SupplierService);
    expenses = TestBed.inject(BusinessExpenseService);
  });
  afterEach(() => localStorage.clear());

  it('guarda y ordena proveedores por nombre; sin nombre se rechaza', async () => {
    await supplier('Zeta');
    await supplier('Alfa');
    expect((await firstValueFrom(suppliers.list())).map((s) => s.name)).toEqual(['Alfa', 'Zeta']);
    await expect(firstValueFrom(suppliers.save({ id: null, name: ' ', phone: '', rnc: '', note: '', isActive: true }))).rejects.toThrow(/nombre/);
  });

  it('una compra calcula su total y deja fuera la línea en blanco', async () => {
    const s = await supplier();
    const p = await firstValueFrom(purchases.save(draft(s.id)));

    expect(p.total).toBe(3201);
    expect(p.items).toHaveLength(2);
    expect(p.expenseId).toBeNull();
  });

  it('pagar crea el gasto en Finanzas, con el proveedor y la referencia, y ata la compra', async () => {
    const s = await supplier('Autopartes Díaz');
    const p = await firstValueFrom(purchases.save(draft(s.id)));

    const paid = await firstValueFrom(purchases.pay(p, 'transferencia', '2026-12-12'));
    const [expense] = await firstValueFrom(expenses.list());

    expect(paid.expenseId).toBe(expense.id);
    expect(expense).toMatchObject({ amount: 3201, vendor: 'Autopartes Díaz', note: 'Compra F-100', category: 'repuestos', method: 'transferencia', date: '2026-12-12' });
    expect((await firstValueFrom(purchases.list()))[0].expenseId).toBe(expense.id);
  });

  it('no se paga dos veces, ni una cancelada, ni una sin monto', async () => {
    const s = await supplier();
    const p = await firstValueFrom(purchases.save(draft(s.id)));
    const paid = await firstValueFrom(purchases.pay(p, 'efectivo', '2026-12-12'));

    await expect(firstValueFrom(purchases.pay(paid, 'efectivo', '2026-12-12'))).rejects.toThrow(/ya está pagada/);
    const cancelled = await firstValueFrom(purchases.save(draft(s.id, { status: 'cancelada' })));
    await expect(firstValueFrom(purchases.pay(cancelled, 'efectivo', '2026-12-12'))).rejects.toThrow(/cancelada/);
    const empty = await firstValueFrom(purchases.save(draft(s.id, { items: [] })));
    await expect(firstValueFrom(purchases.pay(empty, 'efectivo', '2026-12-12'))).rejects.toThrow(/no tiene monto/);
    expect(await firstValueFrom(expenses.list())).toHaveLength(1);
  });

  it('una compra pagada no cambia de líneas, ni se cancela, ni se borra; sí cambia de estado', async () => {
    const s = await supplier();
    const p = await firstValueFrom(purchases.save(draft(s.id)));
    const paid = await firstValueFrom(purchases.pay(p, 'efectivo', '2026-12-12'));
    const same = (over: Partial<PurchaseDraft>) => ({ ...draft(s.id, over), id: paid.id });

    await expect(firstValueFrom(purchases.save(same({ items: [{ description: 'otra', quantity: 1, unitCost: 1 }] })))).rejects.toThrow(/ya no cambia/);
    await expect(firstValueFrom(purchases.save(same({ status: 'cancelada' })))).rejects.toThrow(/no se puede cancelar/);
    await expect(firstValueFrom(purchases.delete(paid))).rejects.toThrow(/no se borra/);
    expect((await firstValueFrom(purchases.save(same({ status: 'recibida' })))).status).toBe('recibida');
  });

  it('una compra sin pagar se borra', async () => {
    const s = await supplier();
    const p = await firstValueFrom(purchases.save(draft(s.id)));
    await firstValueFrom(purchases.delete(p));
    expect(await firstValueFrom(purchases.list())).toEqual([]);
  });
});
