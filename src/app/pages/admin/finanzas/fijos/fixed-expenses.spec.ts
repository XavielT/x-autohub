import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { FixedExpenses } from './fixed-expenses';
import { BusinessExpenseService } from '../../../../../shared/services/business-expense.service';
import { RecurringExpenseService } from '../../../../../shared/services/recurring-expense.service';
import { ToastService } from '../../../../../shared/services/toast.service';
import { BusinessExpense, RecurringDraft } from '../../../../../shared/models/business-expense.model';
import { todayIso } from '../../../../../shared/utils/document-totals';

describe('FixedExpenses (gastos fijos de /admin/finanzas)', () => {
  const toast = { show: vi.fn() };
  const input = (value: string, checked = false) => ({ target: { value, checked } }) as unknown as Event;
  const today = todayIso();

  const template = (over: Partial<RecurringDraft> = {}): RecurringDraft => ({
    id: null, name: 'Alquiler', amount: 25000, category: 'alquiler', vendor: '', method: 'transferencia', dayOfMonth: 1, isActive: true, ...over,
  });

  beforeEach(() => {
    localStorage.clear();
    toast.show.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: ToastService, useValue: toast }] });
  });
  afterEach(() => localStorage.clear());

  async function montar(expenses: BusinessExpense[] = []) {
    const fixture = TestBed.createComponent(FixedExpenses);
    fixture.componentRef.setInput('expenses', expenses);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const generated = vi.fn();
    fixture.componentInstance.generated.subscribe(generated);
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, generated };
  }

  it('sin plantillas invita a crear la primera', async () => {
    const { el } = await montar();
    expect(el.textContent).toContain('Todavía no hay gastos fijos');
  });

  it('avisa cuántos faltan este mes y cuánto suman', async () => {
    const api = TestBed.inject(RecurringExpenseService);
    await firstValueFrom(api.save(template()));
    await firstValueFrom(api.save(template({ name: 'Internet', amount: 3200, dayOfMonth: 1 })));
    const { c, el } = await montar();

    expect(c.pending().map((t) => t.name)).toEqual(['Alquiler', 'Internet']);
    expect(c.pendingTotal()).toBe(28200);
    expect(el.textContent).toContain('2 gastos fijos faltan');
    expect(el.textContent).toContain('Generar los de este mes');
  });

  it('"Generar" anota un gasto por plantilla, con su vínculo, y avisa a la pantalla', async () => {
    const api = TestBed.inject(RecurringExpenseService);
    const t = await firstValueFrom(api.save(template()));
    const { c, generated } = await montar();

    c.generate();
    await vi.waitFor(() => expect(generated).toHaveBeenCalled());

    const saved = await firstValueFrom(TestBed.inject(BusinessExpenseService).list());
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ amount: 25000, recurringId: t.id, date: `${today.slice(0, 7)}-01`, note: 'Gasto fijo: Alquiler' });
    expect(toast.show).toHaveBeenCalledWith('Se anotaron 1 gasto fijo.', 'success');
  });

  it('con el gasto del mes ya anotado no vuelve a ofrecerlo', async () => {
    const api = TestBed.inject(RecurringExpenseService);
    const t = await firstValueFrom(api.save(template()));
    const done = { id: 'e', date: `${today.slice(0, 7)}-01`, amount: 25000, recurringId: t.id } as BusinessExpense;
    const { c, el } = await montar([done]);

    expect(c.pending()).toEqual([]);
    expect(c.isDone(t)).toBe(true);
    expect(el.textContent).toContain('Ya anotado este mes');
    expect(el.textContent).not.toContain('Generar los de este mes');
  });

  it('una plantilla apagada no se ofrece y lo dice', async () => {
    const api = TestBed.inject(RecurringExpenseService);
    await firstValueFrom(api.save(template({ isActive: false })));
    const { c, el } = await montar();

    expect(c.pending()).toEqual([]);
    expect(el.textContent).toContain('Apagado');
  });

  it('crear una plantilla: valida, guarda y la lista', async () => {
    const { c } = await montar();
    c.newTemplate();
    c.save();
    expect(toast.show).toHaveBeenCalledWith(expect.stringContaining('nombre'), 'error');

    c.setText('name', input('Nómina'));
    c.setNumber('amount', input('90000'));
    c.setNumber('dayOfMonth', input('15'));
    c.setCategory(input('nomina'));
    c.save();
    await vi.waitFor(() => expect(c.templates()).toHaveLength(1));

    expect(c.draft()).toBeNull();
    expect(c.templates()[0]).toMatchObject({ name: 'Nómina', amount: 90000, dayOfMonth: 15, category: 'nomina' });
  });

  it('borrar pide confirmar y luego quita la plantilla', async () => {
    const api = TestBed.inject(RecurringExpenseService);
    const t = await firstValueFrom(api.save(template()));
    const { c } = await montar();

    c.remove(t);
    expect(c.confirmingDeleteId()).toBe(t.id);
    c.remove(t);
    await vi.waitFor(() => expect(c.templates()).toHaveLength(0));
  });
});
