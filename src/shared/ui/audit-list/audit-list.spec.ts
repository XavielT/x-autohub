import { TestBed } from '@angular/core/testing';
import { AuditList } from './audit-list';
import { FinanceAuditEntry } from '../../models/finance-audit.model';

const entry = (over: Partial<FinanceAuditEntry>): FinanceAuditEntry => ({
  id: 1, at: new Date(2026, 11, 20, 14, 5), actorName: 'Xaviel', entity: 'documento', entityId: 'd1', code: 'FAC-0003', action: 'abono_quitado',
  summary: 'Quitó el abono de RD$ 400.00 del 2026-12-05 de FAC-0003.', ...over,
});

describe('AuditList', () => {
  function montar(entries: FinanceAuditEntry[]) {
    const fixture = TestBed.createComponent(AuditList);
    fixture.componentRef.setInput('entries', entries);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('muestra cuándo, qué y quién de cada cambio', () => {
    const text = montar([entry({}), entry({ id: 2, actorName: '', summary: 'Creó la factura FAC-0003 de Ana por RD$ 3,000.00.' })]);
    expect(text).toContain('20/12/2026 14:05');
    expect(text).toContain('Quitó el abono de RD$ 400.00');
    expect(text).toContain('Xaviel');
    expect(text).toContain('Sistema');
  });

  it('sin cambios dice que no hay', () => {
    expect(montar([])).toContain('Todavía no hay cambios registrados.');
  });
});
