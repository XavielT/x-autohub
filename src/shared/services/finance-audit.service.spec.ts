import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { FinanceAuditService } from './finance-audit.service';

describe('FinanceAuditService (modo simulado)', () => {
  it('sin base no hay triggers ni historial: la lista está vacía', async () => {
    expect(await firstValueFrom(TestBed.inject(FinanceAuditService).list({ entityId: 'x', limit: 10 }))).toEqual([]);
  });
});
