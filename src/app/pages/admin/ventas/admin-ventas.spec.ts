import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AdminVentas } from './admin-ventas';
import { AdminService } from '../../../../shared/services/admin.service';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { AdminOrderModel } from '../../../../shared/models/admin-order.model';

describe('AdminVentas', () => {
  const now = new Date();
  const order = (over: Partial<AdminOrderModel>): AdminOrderModel =>
    ({
      id: 'o', orderNumber: 1, status: 'delivered', subtotal: 1000, shippingPrice: 0, discount: 0, total: 1000, createdAt: now, paymentConfirmedAt: now,
      items: [{ id: 1, name: 'Pastillas', unitPrice: 500, quantity: 2, partId: 7 }], ...over,
    }) as AdminOrderModel;

  async function montar(orders: AdminOrderModel[] | Error, purchases: 'ok' | 'falla' = 'ok') {
    TestBed.configureTestingModule({
      providers: [
        { provide: AdminService, useValue: { getOrders: () => (orders instanceof Error ? throwError(() => orders) : of(orders)) } },
        { provide: PurchaseService, useValue: { list: () => (purchases === 'falla' ? throwError(() => new Error('x')) : of([])) } },
      ],
    });
    const fixture = TestBed.createComponent(AdminVentas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, fixture };
  }

  it('resume lo vendido del mes y deja aparte lo que espera pago', async () => {
    const { c, el } = await montar([order({}), order({ id: 'b', total: 500, subtotal: 500 }), order({ id: 'c', status: 'awaiting_payment', total: 300 }), order({ id: 'd', status: 'cancelled' })]);

    expect(c.summary()).toMatchObject({ orders: 2, revenue: 1500, averageTicket: 750 });
    expect(c.waiting()).toEqual({ count: 1, total: 300 });
    expect(el.textContent).toContain('RD$ 1,500');
    expect(el.textContent).toContain('Esperando pago');
  });

  it('lo más vendido sale ordenado y sin costo dice que falta', async () => {
    const { c, el } = await montar([order({})]);

    expect(c.products().map((p) => p.name)).toEqual(['Pastillas']);
    expect(c.margin().coverage).toBe(0);
    expect(el.textContent).toContain('Sin costo de compra');
  });

  it('cambiar de período recalcula', async () => {
    const { c } = await montar([order({ createdAt: new Date(2020, 0, 5), paymentConfirmedAt: null })]);
    expect(c.summary().orders).toBe(0);

    c.period.set('todo');
    expect(c.summary().orders).toBe(1);
  });

  it('si fallan las compras, las ventas se ven igual; si fallan los pedidos, se ofrece reintentar', async () => {
    const sinCompras = await montar([order({})], 'falla');
    expect(sinCompras.c.loadError()).toBe(false);
    expect(sinCompras.c.summary().orders).toBe(1);
    TestBed.resetTestingModule();

    const { c, el } = await montar(new Error('boom'));
    expect(c.loadError()).toBe(true);
    expect(el.textContent).toContain('Reintentar');
  });
});
