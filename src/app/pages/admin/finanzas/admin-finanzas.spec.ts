import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AdminFinanzas } from './admin-finanzas';
import { AuthService } from '../../../../shared/services/auth.service';
import { BusinessDocumentService } from '../../../../shared/services/business-document.service';
import { BusinessExpenseService } from '../../../../shared/services/business-expense.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { draftFromTemplate } from '../../../../shared/utils/document-templates';
import { addDaysIso, todayIso } from '../../../../shared/utils/document-totals';

describe('AdminFinanzas (/admin/finanzas)', () => {
  const toast = { show: vi.fn() };
  const input = (value: string) => ({ target: { value } }) as unknown as Event;
  const today = todayIso();

  beforeEach(() => {
    localStorage.clear();
    toast.show.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: ToastService, useValue: toast },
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

  it('cambiar de período recalcula el resumen', async () => {
    const { c } = await montar();
    const mes = c.range();

    c.setPeriod('anio');

    expect(c.range()).not.toEqual(mes);
    expect(c.range().from).toBe(`${today.slice(0, 4)}-01-01`);
  });
});
