import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { StockMinimumService } from './stock-minimum.service';

describe('StockMinimumService (modo simulado)', () => {
  let service: StockMinimumService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(StockMinimumService);
  });
  afterEach(() => localStorage.clear());

  it('sin nada guardado no hay mínimos propios', async () => {
    expect(await firstValueFrom(service.list())).toEqual([]);
  });

  it('fija el mínimo de una pieza y de una opción, y cambiarlo no duplica', async () => {
    await firstValueFrom(service.set(1, null, 5));
    await firstValueFrom(service.set(2, 10, 8));
    await firstValueFrom(service.set(1, null, 6));

    expect(await firstValueFrom(service.list())).toEqual(
      expect.arrayContaining([
        { partId: 1, variantId: null, minimum: 6 },
        { partId: 2, variantId: 10, minimum: 8 },
      ]),
    );
    expect(await firstValueFrom(service.list())).toHaveLength(2);
  });

  it('con null quita el mínimo propio: la pieza vuelve al general', async () => {
    await firstValueFrom(service.set(1, null, 5));
    await firstValueFrom(service.set(1, null, null));
    expect(await firstValueFrom(service.list())).toEqual([]);
  });

  it('rechaza lo que no es un entero de 0 a 999', async () => {
    await expect(firstValueFrom(service.set(1, null, -1))).rejects.toThrow('0 a 999');
    await expect(firstValueFrom(service.set(1, null, 1.5))).rejects.toThrow('0 a 999');
    await expect(firstValueFrom(service.set(1, null, 1000))).rejects.toThrow('0 a 999');
  });
});
