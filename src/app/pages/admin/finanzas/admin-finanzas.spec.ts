import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AdminFinanzas } from './admin-finanzas';
import { of } from 'rxjs';
import { AdminService } from '../../../../shared/services/admin.service';
import { AdminOrderModel } from '../../../../shared/models/admin-order.model';
import { AuthService } from '../../../../shared/services/auth.service';
import { BusinessDocumentService } from '../../../../shared/services/business-document.service';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { SupplierService } from '../../../../shared/services/supplier.service';
import { BusinessExpenseService } from '../../../../shared/services/business-expense.service';
import { RecurringExpenseService } from '../../../../shared/services/recurring-expense.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { draftFromTemplate } from '../../../../shared/utils/document-templates';
import { movements } from '../../../../shared/utils/finance-export';
import { addDaysIso, todayIso } from '../../../../shared/utils/document-totals';

describe('AdminFinanzas (/admin/finanzas)', () => {
  const toast = { show: vi.fn() };
  const input = (value: string) => ({ target: { value } }) as unknown as Event;
  const today = todayIso();
  let orders: AdminOrderModel[] = [];

  beforeEach(() => {
    localStorage.clear();
    toast.show.mockReset();
    orders = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: ToastService, useValue: toast },
        { provide: AdminService, useValue: { getOrders: () => of(orders) } },
        { provide: AuthService, useValue: { user: signal(null) } },
      ],
    });
  });

  afterEach(() => localStorage.clear());

  /** Una factura emitida de RD$ 3,000 que vence en `dueIn` días (negativo = ya venció). */
  async function invoice(name: string, dueIn: number) {
    const documents = TestBed.inject(BusinessDocumentService);
    const d = draftFromTemplate('mecanica', 'factura', today);
    d.customerName = name;
    d.items[0].description = 'Cambio de pastillas';
    d.items[0].quantity = 2;
    d.items[0].unitPrice = 1500;
    d.status = 'emitida';
    d.validUntil = addDaysIso(today, dueIn);
    return firstValueFrom(documents.save(d));
  }

  async function montar() {
    const fixture = TestBed.createComponent(AdminFinanzas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('sin datos muestra todo en cero y avisa que no hay nada por cobrar', async () => {
    const { c, el } = await montar();

    expect(c.summary()).toMatchObject({ collected: 0, expenses: 0, net: 0 });
    expect(c.receivable()).toBe(0);
    expect(el.textContent).toContain('No hay facturas con saldo pendiente');
    expect(el.textContent).toContain('No hay gastos en este período');
  });

  describe('ventas de la tienda', () => {
    const sale = (over: Partial<AdminOrderModel>): AdminOrderModel =>
      ({ id: 'o1', orderNumber: 9, fullName: 'Ana', status: 'delivered', total: 2000, createdAt: new Date(), paymentConfirmedAt: new Date(), items: [], ...over }) as AdminOrderModel;

    it('se suman a lo cobrado, con el desglose Taller y Tienda, y se pueden apagar', async () => {
      orders = [sale({}), sale({ id: 'o2', orderNumber: 10, status: 'awaiting_payment', total: 700 })];
      const { c, fixture, el } = await montar();

      expect(c.summary()).toMatchObject({ collected: 2000, workshopCollected: 0, storeCollected: 2000, storeCount: 1 });
      expect(el.textContent).toContain('Tienda RD$ 2,000.00');
      expect(el.textContent).toContain('Tienda en línea');

      c.setIncludeStore({ target: { checked: false } } as unknown as Event);
      fixture.detectChanges();
      expect(c.summary().collected).toBe(0);
      expect(localStorage.getItem('x-autohub.financeIncludeStore')).toBe('0');
    });

    it('con el costo de lo vendido activado la utilidad resta ese costo y no las compras de inventario', async () => {
      orders = [sale({ items: [{ name: 'Filtro', partId: 1, quantity: 2, unitPrice: 1000 }] as never })];
      const { c } = await montar();
      const exp = { id: 'e1', date: today, amount: 600, category: 'repuestos', vendor: 'Proveedor', method: 'transferencia', note: '', recurringId: null, createdAt: new Date(), updatedAt: new Date() };
      const bought = { id: 'p1', supplierId: 's1', date: today, reference: '', items: [{ description: 'Filtro', quantity: 10, unitCost: 60, partId: 1 }], total: 600, status: 'recibida', expenseId: 'e1', stockReceivedAt: null, note: '', createdAt: new Date(), updatedAt: new Date() };
      c.purchases.set([bought as never]);
      c.expenses.set([exp as never]);

      expect(c.summary()).toMatchObject({ expenses: 600, goodsCost: 0 });
      c.setUseGoods({ target: { checked: true } } as unknown as Event);

      expect(c.summary()).toMatchObject({ expenses: 0, inventoryPurchases: 600, goodsCost: 120, net: 2000 - 120 });
      expect(localStorage.getItem('x-autohub.financeUseGoodsCost')).toBe('1');
    });

    it('el historial de cambios se abre y se cierra, y sin base está vacío', async () => {
      const { c, fixture, el } = await montar();
      c.toggleHistory();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(c.historyOpen()).toBe(true);
      expect(el.textContent).toContain('Todavía no hay cambios registrados.');
      c.toggleHistory();
      expect(c.historyOpen()).toBe(false);
    });

    it('sin ventas pagadas no sale el interruptor ni el desglose', async () => {
      orders = [sale({ status: 'awaiting_payment' })];
      const { c, el } = await montar();

      expect(c.hasStoreSales()).toBe(false);
      expect(el.textContent).not.toContain('Sumar las ventas de la tienda');
    });

    it('lo exportado también lleva las ventas de la tienda', async () => {
      orders = [sale({})];
      const { c } = await montar();
      const rows = movements(c.documents(), c.expenses(), c.range(), c.storeEntries());
      expect(rows).toEqual([expect.objectContaining({ type: 'Venta tienda', income: 2000 })]);
    });
  });

  it('lista lo que falta por cobrar con su atraso, las más atrasadas primero', async () => {
    await invoice('Al día', 10);
    await invoice('Atrasado', -12);
    const { c, el } = await montar();

    expect(c.open().map((d) => d.customerName)).toEqual(['Atrasado', 'Al día']);
    expect(c.receivable()).toBe(6000);
    expect(c.overdueTotal()).toBe(3000);
    expect(el.textContent).toContain('12 días de atraso');
  });

  describe('marcar pagada', () => {
    it('el primer toque pide confirmar y no cobra nada', async () => {
      const doc = await invoice('Ana', 5);
      const { c } = await montar();

      c.settle(doc);

      expect(c.confirmingSettleId()).toBe(doc.id);
      expect(c.receivable()).toBe(3000);
    });

    it('se puede elegir el día en que se pagó: el abono queda con esa fecha y cuenta en ese período', async () => {
      const doc = await invoice('Ana', 5);
      const { c } = await montar();
      const past = addDaysIso(today, -40);

      c.setSettleDate(doc, input(past));
      c.settle(doc);
      c.settle(doc);
      await vi.waitFor(() => expect(c.open()).toHaveLength(0));

      expect(c.documents()[0].payments[0].date).toBe(past);
      expect(c.summary().collected).toBe(past.slice(0, 7) === today.slice(0, 7) ? 3000 : 0);
    });

    it('un monto menor registra un abono: la factura sigue Emitida con el saldo que falta', async () => {
      const doc = await invoice('Ana', 5);
      const { c } = await montar();

      c.setSettleAmount(doc, input('1000'));
      expect(c.paysAll(doc)).toBe(false);
      c.settle(doc);
      c.settle(doc);
      await vi.waitFor(() => expect(c.documents()[0].paid).toBe(1000));

      expect(c.documents()[0]).toMatchObject({ status: 'emitida', paid: 1000 });
      expect(c.receivable()).toBe(2000);
      expect(c.summary().collected).toBe(1000);
      expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('Abono de RD$ 1000.00'));
    });

    it('un monto de más o en cero se rechaza y no cobra nada', async () => {
      const doc = await invoice('Ana', 5);
      const { c } = await montar();

      c.setSettleAmount(doc, input('3500'));
      c.settle(doc);
      expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('no puede ser mayor'), 'error');
      c.setSettleAmount(doc, input('0'));
      c.settle(doc);
      expect(toast.show).toHaveBeenCalledWith('Escribe cuánto pagó el cliente.', 'error');
      expect(c.documents()[0].paid).toBe(0);
    });

    it('una fecha futura se rechaza y no cobra nada', async () => {
      const doc = await invoice('Ana', 5);
      const { c } = await montar();

      c.setSettleDate(doc, input(addDaysIso(today, 3)));
      c.settle(doc);
      c.settle(doc);

      expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('no puede ser futura'), 'error');
      expect(c.open()).toHaveLength(1);
    });

    it('el segundo registra un abono por todo el saldo, de hoy, y la factura pasa a Pagada', async () => {
      const doc = await invoice('Ana', 5);
      const { c } = await montar();

      c.setSettleMethod(doc, input('efectivo'));
      c.settle(doc);
      c.settle(doc);
      await vi.waitFor(() => expect(c.open()).toHaveLength(0));

      const saved = c.documents()[0];
      expect(saved).toMatchObject({ status: 'pagada', paid: 3000 });
      expect(saved.payments[0]).toMatchObject({ amount: 3000, date: today, method: 'efectivo' });
      expect(c.summary().collected).toBe(3000);
      expect(c.summary().collectedByMethod).toEqual([{ method: 'efectivo', amount: 3000 }]);
      expect(toast.show).toHaveBeenCalledWith(`${saved.code} quedó pagada.`);
    });

    it('cambiar el método después del primer toque lo cancela', async () => {
      const doc = await invoice('Ana', 5);
      const { c } = await montar();

      c.settle(doc);
      c.setSettleMethod(doc, input('cheque'));

      expect(c.confirmingSettleId()).toBeNull();
    });

    it('con un abono previo cobra solo lo que faltaba', async () => {
      const doc = await invoice('Ana', 5);
      const documents = TestBed.inject(BusinessDocumentService);
      await firstValueFrom(documents.addPayment(doc, { id: 'x', date: today, amount: 1000, method: 'efectivo', note: '' }));
      const { c } = await montar();

      expect(c.balance(c.open()[0])).toBe(2000);
      c.settle(c.open()[0]);
      c.settle(c.open()[0]);
      await vi.waitFor(() => expect(c.open()).toHaveLength(0));

      expect(c.summary().collected).toBe(3000);
    });
  });

  describe('gastos', () => {
    it('"Nuevo gasto" abre un formulario de hoy, en efectivo', async () => {
      const { c } = await montar();

      c.newExpense();

      expect(c.draft()).toMatchObject({ id: null, date: today, amount: 0, method: 'efectivo' });
    });

    it('no guarda un gasto sin monto y avisa por qué', async () => {
      const { c } = await montar();
      c.newExpense();

      c.save();

      expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('más de cero'), 'error');
      expect(c.expenses()).toHaveLength(0);
    });

    it('guarda un gasto, entra al resumen y baja la utilidad', async () => {
      const { c, el, fixture } = await montar();
      c.newExpense();
      c.setAmount(input('1250.50'));
      c.setCategory(input('alquiler'));
      c.setText('vendor', input('Local Plaza'));

      c.save();
      await vi.waitFor(() => expect(c.expenses()).toHaveLength(1));
      fixture.detectChanges();

      expect(c.draft()).toBeNull();
      expect(c.summary()).toMatchObject({ expenses: 1250.5, net: -1250.5 });
      expect(c.summary().expensesByCategory).toEqual([{ category: 'alquiler', amount: 1250.5 }]);
      expect(el.textContent).toContain('Local Plaza');
      expect(el.textContent).toContain('Pérdida');
    });

    it('un gasto de otro mes no cuenta en "Este mes" pero sí en "Todo", y se avisa al guardarlo', async () => {
      const { c } = await montar();
      c.newExpense();
      c.setText('date', input('2020-01-15'));
      c.setAmount(input('500'));

      c.save();
      await vi.waitFor(() => expect(c.expenses()).toHaveLength(1));

      expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('fuera del período'));
      expect(c.summary().expenses).toBe(0);
      c.setPeriod('todo');
      expect(c.summary().expenses).toBe(500);
      expect(c.periodExpenses()).toHaveLength(1);
    });

    it('borrar pide confirmar y luego quita el gasto', async () => {
      const expenses = TestBed.inject(BusinessExpenseService);
      const saved = await firstValueFrom(
        expenses.save({ id: null, date: today, amount: 100, category: 'otros', vendor: '', method: 'efectivo', note: '' }),
      );
      const { c } = await montar();

      c.remove(saved);
      expect(c.confirmingDeleteId()).toBe(saved.id);
      expect(c.expenses()).toHaveLength(1);

      c.remove(saved);
      await vi.waitFor(() => expect(c.expenses()).toHaveLength(0));
    });
  });

  describe('comparar y exportar', () => {
    const expenseOn = (date: string, amount: number) =>
      firstValueFrom(TestBed.inject(BusinessExpenseService).save({ id: null, date, amount, category: 'otros', vendor: '', method: 'efectivo', note: '' }));
    const monthsAgo = (n: number) => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-10`;
    };

    it('compara cada cifra con el período anterior y lo dice con palabras', async () => {
      await expenseOn(today, 150);
      await expenseOn(monthsAgo(1), 100);
      const { c, el } = await montar();

      expect(c.changes().expenses).toBe(50);
      expect(c.changes().collected).toBeNull(); // el mes pasado no hubo cobros: no hay base
      expect(c.changeText(50)).toBe('▲ 50 % más que el período anterior');
      expect(c.changeText(-20)).toBe('▼ 20 % menos que el período anterior');
      expect(c.changeText(0)).toBe('igual que el período anterior');
      expect(c.changeText(null)).toBe('');
      expect(el.textContent).toContain('▲ 50 % más que el período anterior');
      expect(el.textContent).toContain('compara contra el mes anterior completo');
    });

    it('"Todo" no se compara con nada', async () => {
      const { c } = await montar();
      c.setPeriod('todo');

      expect(c.previousSummary()).toBeNull();
      expect(c.changes()).toEqual({ collected: null, expenses: null, invoiced: null });
    });

    it('sin movimientos no exporta el CSV y avisa', async () => {
      const { c } = await montar();
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      c.exportCsv();

      expect(click).not.toHaveBeenCalled();
      expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('No hay cobros ni gastos'), 'error');
      click.mockRestore();
    });

    it('con movimientos descarga el CSV y el PDF del período', async () => {
      await expenseOn(today, 80);
      const { c } = await montar();
      const names: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        names.push(this.download);
      });
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();

      c.exportCsv();
      c.exportPdf();
      await vi.waitFor(() => expect(names).toHaveLength(2));

      expect(names).toEqual([`finanzas-mes-${today}.csv`, `finanzas-mes-${today}.pdf`]);
      click.mockRestore();
    });
  });

  it('generar un gasto fijo desde su sección lo mete al resumen del mes', async () => {
    await firstValueFrom(
      TestBed.inject(RecurringExpenseService).save({ id: null, name: 'Alquiler', amount: 25000, category: 'alquiler', vendor: '', method: 'transferencia', dayOfMonth: 1, isActive: true }),
    );
    const { c, el, fixture } = await montar();
    expect(c.summary().expenses).toBe(0);

    el.querySelector<HTMLButtonElement>('app-fixed-expenses .fx__pending .tl__btn')!.click();
    await vi.waitFor(() => expect(c.expenses()).toHaveLength(1));
    fixture.detectChanges();

    expect(c.summary()).toMatchObject({ expenses: 25000, net: -25000 });
    expect(c.summary().expensesByCategory).toEqual([{ category: 'alquiler', amount: 25000 }]);
  });

  describe('recordatorio por WhatsApp', () => {
    async function withPhone(name: string, dueIn: number, phone: string) {
      const documents = TestBed.inject(BusinessDocumentService);
      const d = draftFromTemplate('mecanica', 'factura', today);
      d.customerName = name;
      d.customerPhone = phone;
      d.items[0].description = 'Cambio de pastillas';
      d.items[0].unitPrice = 1500;
      d.status = 'emitida';
      d.validUntil = addDaysIso(today, dueIn);
      return firstValueFrom(documents.save(d));
    }

    it('una factura vencida con teléfono trae el enlace con el mensaje listo', async () => {
      const doc = await withPhone('Ana Lora', -10, '809 555 0134');
      const { c, el } = await montar();

      const link = c.reminderLink(doc);
      expect(link).toContain('https://wa.me/18095550134');
      expect(decodeURIComponent(link)).toContain('Hola Ana');
      expect(decodeURIComponent(link)).toContain(doc.code);
      expect(decodeURIComponent(link)).toContain('hace 10 días');
      expect(el.textContent).toContain('Recordar por WhatsApp');
    });

    it('una factura que todavía no vence no lleva recordatorio', async () => {
      const doc = await withPhone('Ana Lora', 5, '809 555 0134');
      const { c, el } = await montar();

      expect(c.reminderLink(doc)).toBe('');
      expect(el.textContent).not.toContain('Recordar por WhatsApp');
    });

    it('vencida pero sin teléfono: no hay enlace y la pantalla lo dice', async () => {
      const doc = await withPhone('Sin Número', -3, '');
      const { c, el } = await montar();

      expect(c.reminderLink(doc)).toBe('');
      expect(el.textContent).toContain('Sin teléfono para recordarle');
    });
  });

  describe('tendencia mensual', () => {
    it('muestra seis meses, el actual al final, y se puede pasar a doce', async () => {
      await firstValueFrom(
        TestBed.inject(BusinessExpenseService).save({ id: null, date: today, amount: 500, category: 'otros', vendor: '', method: 'efectivo', note: '' }),
      );
      const { c, el, fixture } = await montar();

      expect(c.trend()).toHaveLength(6);
      expect(c.trend().at(-1)).toMatchObject({ month: today.slice(0, 7), expenses: 500, net: -500 });
      expect(el.querySelectorAll('.fin__month')).toHaveLength(6);

      c.trendMonths.set(12);
      fixture.detectChanges();
      expect(el.querySelectorAll('.fin__month')).toHaveLength(12);
    });

    it('cada mes dice sus cifras con palabras para quien no ve la gráfica', async () => {
      const { el } = await montar();
      expect(el.querySelector('.fin__month')!.getAttribute('aria-label')).toMatch(/^[a-z]{3} \d{2}: cobrado RD\$ 0\.00, gastos RD\$ 0\.00, utilidad RD\$ 0\.00$/);
    });

    it('la barra más alta es 100 % y las demás son proporcionales; un monto pequeño igual se ve', async () => {
      const expenses = TestBed.inject(BusinessExpenseService);
      await firstValueFrom(expenses.save({ id: null, date: today, amount: 1000, category: 'otros', vendor: '', method: 'efectivo', note: '' }));
      const { c } = await montar();

      expect(c.barHeight(1000)).toBe(100);
      expect(c.barHeight(500)).toBe(50);
      expect(c.barHeight(1)).toBe(3);
      expect(c.barHeight(0)).toBe(0);
    });
  });

  describe('por pagar a proveedores', () => {
    it('sin compras sin pagar no sale la sección', async () => {
      const { el } = await montar();
      expect(el.textContent).not.toContain('Por pagar a proveedores');
    });

    it('con compras sin pagar dice cuánto se debe y la posición contra lo que te deben', async () => {
      const suppliers = TestBed.inject(SupplierService);
      const s = await firstValueFrom(suppliers.save({ id: null, name: 'Autopartes', phone: '', rnc: '', note: '', isActive: true }));
      const purchases = TestBed.inject(PurchaseService);
      await firstValueFrom(purchases.save({ id: null, supplierId: s.id, date: today, reference: 'F-1', items: [{ description: 'x', quantity: 1, unitCost: 800 }], status: 'pedida', note: '' }));
      const paid = await firstValueFrom(purchases.save({ id: null, supplierId: s.id, date: today, reference: 'F-2', items: [{ description: 'y', quantity: 1, unitCost: 300 }], status: 'recibida', note: '' }));
      await firstValueFrom(purchases.pay(paid, 'efectivo', today));
      const { c, el } = await montar();

      expect(c.pending()).toMatchObject({ payable: 800, payableCount: 1 });
      expect(el.textContent).toContain('Por pagar a proveedores');
      expect(el.textContent).toContain('en contra');
    });
  });

  describe('por facturar', () => {
    async function quote(name: string) {
      const documents = TestBed.inject(BusinessDocumentService);
      const d = draftFromTemplate('mecanica', 'cotizacion', today);
      d.customerName = name;
      d.items[0].description = 'Cambio de pastillas';
      d.items[0].quantity = 2;
      d.items[0].unitPrice = 1500;
      d.status = 'aceptada';
      return firstValueFrom(documents.save(d));
    }

    it('sin cotizaciones aceptadas no sale la sección', async () => {
      const { el } = await montar();
      expect(el.textContent).not.toContain('Por facturar');
    });

    it('lista las aceptadas sin factura con lo que suman', async () => {
      await quote('Luis');
      await quote('Marta');
      const { c, el } = await montar();

      expect(c.toBill()).toHaveLength(2);
      expect(c.toBillTotal()).toBe(6000);
      expect(el.textContent).toContain('2 cotizaciones aceptadas');
    });

    it('una cotización ya facturada sale de la lista', async () => {
      const q = await quote('Luis');
      const documents = TestBed.inject(BusinessDocumentService);
      await firstValueFrom(documents.save(documents.duplicate(q, 'factura')));
      const { c } = await montar();

      expect(c.toBill()).toEqual([]);
    });
  });

  it('cambiar de período recalcula el resumen', async () => {
    const { c } = await montar();
    const mes = c.range();

    c.setPeriod('anio');

    expect(c.range()).not.toEqual(mes);
    expect(c.range().from).toBe(`${today.slice(0, 4)}-01-01`);
  });
});
