import { RecurringDraft, RecurringExpense } from '../models/business-expense.model';
import { dueDate, expenseFromRecurring, monthOf, pendingRecurring, validateRecurringDraft } from './recurring-expenses';

const tpl = (over: Partial<RecurringExpense> = {}): RecurringExpense => ({
  id: 'r1', name: 'Alquiler', amount: 25000, category: 'alquiler', vendor: 'Plaza SRL', method: 'transferencia', dayOfMonth: 5, isActive: true,
  createdAt: new Date(), updatedAt: new Date(), ...over,
});

describe('gastos fijos: qué falta por generar', () => {
  it('la fecha de la plantilla es el día de este mes', () => {
    expect(monthOf('2026-12-29')).toBe('2026-12');
    expect(dueDate(tpl({ dayOfMonth: 5 }), '2026-12-29')).toBe('2026-12-05');
    expect(dueDate(tpl({ dayOfMonth: 28 }), '2027-02-03')).toBe('2027-02-28');
  });

  it('ofrece las activas cuyo día ya llegó y no tienen su gasto del mes', () => {
    const list = [tpl(), tpl({ id: 'r2', name: 'Internet', dayOfMonth: 1 })];
    expect(pendingRecurring(list, [], '2026-12-29').map((t) => t.name)).toEqual(['Internet', 'Alquiler']);
  });

  it('no ofrece una cuyo día todavía no llega (sería un gasto del futuro)', () => {
    expect(pendingRecurring([tpl({ dayOfMonth: 20 })], [], '2026-12-10')).toEqual([]);
    expect(pendingRecurring([tpl({ dayOfMonth: 20 })], [], '2026-12-20')).toHaveLength(1);
  });

  it('no ofrece una apagada', () => {
    expect(pendingRecurring([tpl({ isActive: false })], [], '2026-12-29')).toEqual([]);
  });

  it('no repite la que ya generó su gasto este mes, pero sí cuenta el mes siguiente', () => {
    const done = [{ recurringId: 'r1', date: '2026-12-05' }];
    expect(pendingRecurring([tpl()], done, '2026-12-29')).toEqual([]);
    expect(pendingRecurring([tpl()], done, '2027-01-29')).toHaveLength(1);
  });

  it('un gasto anotado a mano o de otra plantilla no cuenta como hecho', () => {
    const others = [{ recurringId: null, date: '2026-12-05' }, { recurringId: 'otra', date: '2026-12-05' }];
    expect(pendingRecurring([tpl()], others, '2026-12-29')).toHaveLength(1);
  });

  it('el gasto generado lleva la fecha, los datos, el vínculo y una nota que dice de cuál fue', () => {
    expect(expenseFromRecurring(tpl(), '2026-12-29')).toEqual({
      id: null, date: '2026-12-05', amount: 25000, category: 'alquiler', vendor: 'Plaza SRL', method: 'transferencia',
      note: 'Gasto fijo: Alquiler', recurringId: 'r1',
    });
  });
});

describe('gastos fijos: validar la plantilla', () => {
  const ok: RecurringDraft = { id: null, name: 'Internet', amount: 3200, category: 'servicios', vendor: '', method: 'tarjeta', dayOfMonth: 15, isActive: true };

  it('una plantilla completa es válida', () => {
    expect(validateRecurringDraft(ok)).toBeNull();
  });

  it('pide nombre, monto, y un día entre 1 y 28', () => {
    expect(validateRecurringDraft({ ...ok, name: '  ' })).toMatch(/nombre/);
    expect(validateRecurringDraft({ ...ok, amount: 0 })).toMatch(/más de cero/);
    expect(validateRecurringDraft({ ...ok, dayOfMonth: 0 })).toMatch(/entre 1 y 28/);
    expect(validateRecurringDraft({ ...ok, dayOfMonth: 29 })).toMatch(/entre 1 y 28/);
    expect(validateRecurringDraft({ ...ok, dayOfMonth: 10.5 })).toMatch(/entre 1 y 28/);
    expect(validateRecurringDraft({ ...ok, category: 'viajes' as never })).toMatch(/en qué se gasta/);
  });
});
