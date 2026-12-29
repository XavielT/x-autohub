import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { FinanceTargetService } from './finance-target.service';

describe('FinanceTargetService (modo simulado)', () => {
  let service: FinanceTargetService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(FinanceTargetService);
  });
  afterEach(() => localStorage.clear());

  it('sin nada guardado no hay metas', async () => {
    expect(await firstValueFrom(service.list())).toEqual({});
  });

  it('guarda las metas y las devuelve', async () => {
    await firstValueFrom(service.saveAll({ income: 200000, alquiler: 25000.456 }));

    expect(await firstValueFrom(service.list())).toEqual({ income: 200000, alquiler: 25000.46 });
  });

  it('guardar de nuevo deja exactamente lo que llega: lo que falta se quita', async () => {
    await firstValueFrom(service.saveAll({ income: 200000, alquiler: 25000 }));
    await firstValueFrom(service.saveAll({ alquiler: 26000 }));

    expect(await firstValueFrom(service.list())).toEqual({ alquiler: 26000 });
  });

  it('rechaza una meta de cero o negativa', async () => {
    await expect(firstValueFrom(service.saveAll({ income: 0 }))).rejects.toThrow(/mayor que cero/);
    await expect(firstValueFrom(service.saveAll({ alquiler: -1 }))).rejects.toThrow(/mayor que cero/);
    expect(await firstValueFrom(service.list())).toEqual({});
  });
});
