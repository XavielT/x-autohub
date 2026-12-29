import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { AdminCompras } from './admin-compras';
import { BusinessExpenseService } from '../../../../shared/services/business-expense.service';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { SupplierService } from '../../../../shared/services/supplier.service';
import { ToastService } from '../../../../shared/services/toast.service';

describe('AdminCompras', () => {
  const toast = { show: vi.fn() };
  const ev = (value: string) => ({ target: { value } }) as unknown as Event;

  beforeEach(() => {
    localStorage.clear();
    toast.show.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: ToastService, useValue: toast }] });
  });
  afterEach(() => localStorage.clear());

  async function montar() {
    const fixture = TestBed.createComponent(AdminCompras);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  const mkSupplier = (name = 'Autopartes') =>
    firstValueFrom(TestBed.inject(SupplierService).save({ id: null, name, phone: '', rnc: '', note: '', isActive: true }));

  it('sin proveedores, una compra nueva manda a crear uno', async () => {
    const { c, el } = await montar();
    expect(el.textContent).toContain('Todavía no hay compras');

    c.newPurchase();

    expect(c.purchaseDraft()).toBeNull();
    expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('agrega un proveedor'), 'error');
  });

  it('registra una compra con líneas y muestra el total que calculará la base', async () => {
    await mkSupplier();
    const { c, el, fixture } = await montar();

    c.newPurchase();
    c.setItem(0, 'description', ev('Pastillas'));
    c.setItem(0, 'quantity', ev('2'));
    c.setItem(0, 'unitCost', ev('1500.5'));
    c.addItem();
    c.setItem(1, 'description', ev('Filtro'));
    c.setItem(1, 'unitCost', ev('200'));
    fixture.detectChanges();
    expect(c.draftTotal()).toBe(3201);
    expect(el.textContent).toContain('Total: RD$ 3,201.00');

    c.savePurchase();
    await vi.waitFor(() => expect(c.purchaseDraft()).toBeNull());
    fixture.detectChanges();

    expect(c.purchases()).toHaveLength(1);
    expect(c.payable()).toBe(3201);
    expect(el.textContent).toContain('Por pagar');
    expect(toast.show).toHaveBeenCalledWith('Compra guardada.');
  });

  it('pagar crea el gasto y la compra sale de "por pagar"', async () => {
    const s = await mkSupplier();
    await firstValueFrom(
      TestBed.inject(PurchaseService).save({ id: null, supplierId: s.id, date: '2026-12-10', reference: 'F-1', items: [{ description: 'x', quantity: 1, unitCost: 500 }], status: 'recibida', note: '' }),
    );
    const { c, fixture } = await montar();

    c.startPay(c.purchases()[0]);
    c.setPayMethod(ev('tarjeta'));
    c.confirmPay(c.purchases()[0]);
    await vi.waitFor(() => expect(c.purchases()[0].expenseId).not.toBeNull());
    fixture.detectChanges();

    expect(c.payable()).toBe(0);
    const [expense] = await firstValueFrom(TestBed.inject(BusinessExpenseService).list());
    expect(expense).toMatchObject({ amount: 500, method: 'tarjeta', vendor: 'Autopartes' });
    expect(c.canPay(c.purchases()[0])).toBe(false);
  });

  it('el filtro separa las por pagar de las pagadas', async () => {
    const s = await mkSupplier();
    const api = TestBed.inject(PurchaseService);
    const mk = (ref: string) => firstValueFrom(api.save({ id: null, supplierId: s.id, date: '2026-12-10', reference: ref, items: [{ description: 'x', quantity: 1, unitCost: 100 }], status: 'pedida', note: '' }));
    const a = await mk('A');
    await mk('B');
    await firstValueFrom(api.pay(a, 'efectivo', '2026-12-11'));
    const { c } = await montar();

    c.filter.set('porPagar');
    expect(c.visible().map((p) => p.reference)).toEqual(['B']);
    c.filter.set('pagadas');
    expect(c.visible().map((p) => p.reference)).toEqual(['A']);
    c.filter.set('todas');
    expect(c.visible()).toHaveLength(2);
  });

  it('un proveedor con compras no se borra desde la pantalla', async () => {
    const s = await mkSupplier();
    await firstValueFrom(TestBed.inject(PurchaseService).save({ id: null, supplierId: s.id, date: '2026-12-10', reference: '', items: [], status: 'pedida', note: '' }));
    const { c } = await montar();

    c.removeSupplier(c.suppliers()[0]);

    expect(c.suppliers()).toHaveLength(1);
    expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('tiene compras'), 'error');
  });

  it('crea y borra un proveedor sin compras (con doble toque)', async () => {
    const { c } = await montar();
    c.tab.set('proveedores');
    c.newSupplier();
    c.setSupplierText('name', ev('Nuevo Prov'));
    c.saveSupplier();
    await vi.waitFor(() => expect(c.suppliers()).toHaveLength(1));

    c.removeSupplier(c.suppliers()[0]);
    expect(c.suppliers()).toHaveLength(1);
    c.removeSupplier(c.suppliers()[0]);
    await vi.waitFor(() => expect(c.suppliers()).toHaveLength(0));
  });
});
