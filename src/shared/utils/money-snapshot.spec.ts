import { BusinessDocument } from '../models/business-document.model';
import { Purchase } from '../models/purchase.model';
import { moneySnapshot } from './money-snapshot';

const doc = (over: Partial<BusinessDocument>): BusinessDocument =>
  ({ id: 'd', kind: 'factura', status: 'emitida', code: 'FAC-1', number: 1, customerName: 'X', issueDate: '2026-12-01', validUntil: null, total: 1000, paid: 0, sourceId: null, payments: [], ...over }) as BusinessDocument;

const purchase = (over: Partial<Purchase>): Purchase => ({
  id: 'p', supplierId: 's', date: '2026-12-01', reference: '', items: [], total: 500, status: 'pedida', expenseId: null, stockReceivedAt: null, note: '', createdAt: new Date(), updatedAt: new Date(), ...over,
});

describe('dinero pendiente (resumen de hoy)', () => {
  const today = '2026-12-29';

  it('sin nada todo está en cero', () => {
    expect(moneySnapshot([], [], today)).toEqual({
      receivable: 0, receivableCount: 0, overdueCount: 0, overdueTotal: 0, toBillCount: 0, toBillTotal: 0, payable: 0, payableCount: 0, position: 0,
    });
  });

  it('suma lo que te deben (saldo, no total) y separa lo vencido', () => {
    const s = moneySnapshot(
      [
        doc({ id: 'a', total: 1000, paid: 400, validUntil: '2026-12-10' }),
        doc({ id: 'b', total: 500, validUntil: '2027-01-05' }),
        doc({ id: 'c', status: 'pagada', paid: 1000 }),
        doc({ id: 'd', status: 'anulada' }),
        doc({ id: 'e', status: 'borrador' }),
      ],
      [],
      today,
    );
    expect(s).toMatchObject({ receivable: 1100, receivableCount: 2, overdueCount: 1, overdueTotal: 600 });
  });

  it('cuenta las cotizaciones aceptadas sin factura', () => {
    const s = moneySnapshot(
      [doc({ id: 'q1', kind: 'cotizacion', status: 'aceptada', total: 2000 }), doc({ id: 'q2', kind: 'cotizacion', status: 'aceptada', total: 300 }), doc({ id: 'f', sourceId: 'q2' })],
      [],
      today,
    );
    expect(s).toMatchObject({ toBillCount: 1, toBillTotal: 2000 });
  });

  it('lo que debes son las compras sin pagar y no canceladas, y la posición es por cobrar menos por pagar', () => {
    const s = moneySnapshot(
      [doc({ total: 1000 })],
      [purchase({ total: 300 }), purchase({ id: 'p2', total: 200, status: 'recibida' }), purchase({ id: 'p3', total: 999, expenseId: 'e' }), purchase({ id: 'p4', total: 50, status: 'cancelada' })],
      today,
    );
    expect(s).toMatchObject({ payable: 500, payableCount: 2, receivable: 1000, position: 500 });
  });

  it('la posición puede ser negativa si debes más de lo que te deben', () => {
    expect(moneySnapshot([], [purchase({ total: 800 })], today).position).toBe(-800);
  });
});
