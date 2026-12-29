import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { BusinessExpenseService } from './business-expense.service';
import { ExpenseDraft } from '../models/business-expense.model';

describe('BusinessExpenseService (modo simulado)', () => {
  let service: BusinessExpenseService;

  const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
    id: null,
    date: '2026-11-10',
    amount: 2500,
    category: 'repuestos',
    vendor: ' Autopartes Díaz ',
    method: 'transferencia',
    note: ' Factura 884 ',
    ...over,
  });

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(BusinessExpenseService);
  });

  afterEach(() => localStorage.clear());

  it('guarda un gasto limpiando los espacios y lo devuelve en la lista', async () => {
    const saved = await firstValueFrom(service.save(draft()));

    expect(saved).toMatchObject({ date: '2026-11-10', amount: 2500, vendor: 'Autopartes Díaz', note: 'Factura 884' });
    expect((await firstValueFrom(service.list())).map((e) => e.id)).toEqual([saved.id]);
  });

  it('la lista va del gasto más reciente al más viejo', async () => {
    await firstValueFrom(service.save(draft({ date: '2026-11-01', amount: 1 })));
    await firstValueFrom(service.save(draft({ date: '2026-11-20', amount: 2 })));
    await firstValueFrom(service.save(draft({ date: '2026-11-10', amount: 3 })));

    expect((await firstValueFrom(service.list())).map((e) => e.date)).toEqual(['2026-11-20', '2026-11-10', '2026-11-01']);
  });

  it('guardar con id edita el mismo gasto', async () => {
    const first = await firstValueFrom(service.save(draft()));
    await firstValueFrom(service.save(draft({ id: first.id, amount: 3100.5 })));

    const all = await firstValueFrom(service.list());
    expect(all).toHaveLength(1);
    expect(all[0].amount).toBe(3100.5);
  });

  it('no guarda un monto de cero, negativo, sin fecha o con una categoría inventada', async () => {
    await expect(firstValueFrom(service.save(draft({ amount: 0 })))).rejects.toThrow(/más de cero/);
    await expect(firstValueFrom(service.save(draft({ amount: -5 })))).rejects.toThrow(/más de cero/);
    await expect(firstValueFrom(service.save(draft({ date: '' })))).rejects.toThrow(/fecha/);
    await expect(firstValueFrom(service.save(draft({ category: 'viajes' as never })))).rejects.toThrow(/en qué se gastó/);
    expect(await firstValueFrom(service.list())).toHaveLength(0);
  });

  it('borra un gasto', async () => {
    const a = await firstValueFrom(service.save(draft()));
    const b = await firstValueFrom(service.save(draft({ amount: 10 })));
    await firstValueFrom(service.delete(a));

    expect((await firstValueFrom(service.list())).map((e) => e.id)).toEqual([b.id]);
  });
});
