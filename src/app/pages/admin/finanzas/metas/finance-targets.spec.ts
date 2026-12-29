import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { FinanceTargetsPanel } from './finance-targets';
import { FinanceTargetService } from '../../../../../shared/services/finance-target.service';
import { ToastService } from '../../../../../shared/services/toast.service';
import { BusinessDocument } from '../../../../../shared/models/business-document.model';
import { BusinessExpense, FinanceTargets } from '../../../../../shared/models/business-expense.model';
import { todayIso } from '../../../../../shared/utils/document-totals';

describe('FinanceTargetsPanel (metas de /admin/finanzas)', () => {
  const toast = { show: vi.fn() };
  const today = todayIso();
  const input = (value: string) => ({ target: { value } }) as unknown as Event;

  const factura = (amount: number) =>
    ({ id: 'f', kind: 'factura', status: 'pagada', code: 'FAC-1', customerName: 'X', issueDate: today, total: amount, paid: amount, payments: [{ id: 'p', date: today, amount, method: 'efectivo', note: '' }] }) as unknown as BusinessDocument;
  const gasto = (amount: number, category: BusinessExpense['category']) =>
    ({ id: `${category}${amount}`, date: today, amount, category, vendor: '', method: 'efectivo', note: '', recurringId: null }) as BusinessExpense;

  beforeEach(() => {
    localStorage.clear();
    toast.show.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: ToastService, useValue: toast }] });
  });
  afterEach(() => localStorage.clear());

  async function montar(targets: FinanceTargets, documents: BusinessDocument[] = [], expenses: BusinessExpense[] = []) {
    await firstValueFrom(TestBed.inject(FinanceTargetService).saveAll(targets));
    const fixture = TestBed.createComponent(FinanceTargetsPanel);
    fixture.componentRef.setInput('documents', documents);
    fixture.componentRef.setInput('expenses', expenses);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('sin metas invita a ponerlas', async () => {
    const { el } = await montar({});
    expect(el.textContent).toContain('Todavía no hay metas');
    expect(el.textContent).toContain('+ Poner metas');
  });

  it('la meta de cobros muestra el avance del mes y lo que falta', async () => {
    const { c, el } = await montar({ income: 100000 }, [factura(30000)]);

    expect(c.income()).toMatchObject({ actual: 30000, percent: 30, remaining: 70000 });
    expect(el.textContent).toContain('30 %');
    expect(el.textContent).toContain('faltan RD$ 70,000.00');
  });

  it('pasarse de la meta de cobros es bueno y se celebra', async () => {
    const { el } = await montar({ income: 10000 }, [factura(12500)]);
    expect(el.textContent).toContain('Meta superada por RD$ 2,500.00');
  });

  it('un presupuesto pasado se dice con palabras, y uno cerca del tope también', async () => {
    const { c, el } = await montar(
      { alquiler: 10000, repuestos: 10000, nomina: 10000 },
      [],
      [gasto(12000, 'alquiler'), gasto(8500, 'repuestos'), gasto(1000, 'nomina')],
    );

    expect(c.budgets().map((b) => [b.category, b.state])).toEqual([
      ['repuestos', 'cerca'],
      ['alquiler', 'pasado'],
      ['nomina', 'bien'],
    ]);
    expect(el.textContent).toContain('Te pasaste por RD$ 2,000.00');
    expect(el.textContent).toContain('Cerca del tope');
  });

  it('solo salen las categorías con presupuesto, y un gasto sin presupuesto no aparece', async () => {
    const { c } = await montar({ alquiler: 5000 }, [], [gasto(100, 'otros')]);
    expect(c.budgets().map((b) => b.category)).toEqual(['alquiler']);
  });

  it('un gasto de otro mes no cuenta en el avance de este mes', async () => {
    const old = { ...gasto(9999, 'alquiler'), date: '2020-01-10' };
    const { c } = await montar({ alquiler: 5000 }, [], [old]);
    expect(c.budgets()[0]).toMatchObject({ actual: 0, percent: 0 });
  });

  it('editar: pone metas, y vaciar un campo la quita', async () => {
    const { c } = await montar({ income: 100000, alquiler: 5000 });

    c.edit();
    expect(c.valueOf('income')).toBe('100000');
    c.setValue('income', input(''));
    c.setValue('marketing', input('8,000'));
    c.save();
    await vi.waitFor(() => expect(c.editing()).toBeNull());

    expect(c.targets()).toEqual({ alquiler: 5000, marketing: 8000 });
    expect(c.income()).toBeNull();
    expect(toast.show).toHaveBeenCalledWith('Metas guardadas.');
    expect(await firstValueFrom(TestBed.inject(FinanceTargetService).list())).toEqual({ alquiler: 5000, marketing: 8000 });
  });

  it('un monto inválido no se guarda y avisa', async () => {
    const { c } = await montar({});
    c.edit();
    c.setValue('income', input('mucho'));

    c.save();

    expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('solo montos'), 'error');
    expect(c.editing()).not.toBeNull();
  });
});
