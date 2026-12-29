import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { RecurringExpenseService } from './recurring-expense.service';
import { BusinessExpenseService } from './business-expense.service';
import { RecurringDraft } from '../models/business-expense.model';

describe('RecurringExpenseService (modo simulado)', () => {
  let service: RecurringExpenseService;
  const draft = (over: Partial<RecurringDraft> = {}): RecurringDraft => ({
    id: null, name: ' Alquiler ', amount: 25000, category: 'alquiler', vendor: ' Plaza ', method: 'transferencia', dayOfMonth: 5, isActive: true, ...over,
  });

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(RecurringExpenseService);
  });
  afterEach(() => localStorage.clear());

  it('guarda limpiando espacios y lista por día del mes', async () => {
    await firstValueFrom(service.save(draft({ name: 'Internet', dayOfMonth: 20 })));
    const a = await firstValueFrom(service.save(draft()));

    expect(a).toMatchObject({ name: 'Alquiler', vendor: 'Plaza', dayOfMonth: 5, isActive: true });
    expect((await firstValueFrom(service.list())).map((r) => r.name)).toEqual(['Alquiler', 'Internet']);
  });

  it('guardar con id edita la misma plantilla', async () => {
    const a = await firstValueFrom(service.save(draft()));
    await firstValueFrom(service.save(draft({ id: a.id, amount: 27000, isActive: false })));

    const all = await firstValueFrom(service.list());
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ amount: 27000, isActive: false });
  });

  it('rechaza una plantilla inválida y no guarda nada', async () => {
    await expect(firstValueFrom(service.save(draft({ dayOfMonth: 31 })))).rejects.toThrow(/entre 1 y 28/);
    expect(await firstValueFrom(service.list())).toHaveLength(0);
  });

  it('borrar una plantilla no borra los gastos que ya salieron de ella', async () => {
    const expenses = TestBed.inject(BusinessExpenseService);
    const t = await firstValueFrom(service.save(draft()));
    const e = await firstValueFrom(
      expenses.save({ id: null, date: '2026-12-05', amount: 25000, category: 'alquiler', vendor: '', method: 'transferencia', note: '', recurringId: t.id }),
    );
    expect(e.recurringId).toBe(t.id);

    await firstValueFrom(service.delete(t));

    expect(await firstValueFrom(service.list())).toHaveLength(0);
    expect(await firstValueFrom(expenses.list())).toHaveLength(1);
  });

  it('editar un gasto generado conserva el vínculo con su plantilla', async () => {
    const expenses = TestBed.inject(BusinessExpenseService);
    const e = await firstValueFrom(
      expenses.save({ id: null, date: '2026-12-05', amount: 100, category: 'alquiler', vendor: '', method: 'efectivo', note: '', recurringId: 'r9' }),
    );
    const edited = await firstValueFrom(expenses.save({ id: e.id, date: '2026-12-06', amount: 120, category: 'alquiler', vendor: '', method: 'efectivo', note: '' }));

    expect(edited).toMatchObject({ amount: 120, recurringId: 'r9' });
  });
});
