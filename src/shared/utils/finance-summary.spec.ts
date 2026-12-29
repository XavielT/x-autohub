import { BusinessDocument, DocumentPayment } from '../models/business-document.model';
import { BusinessExpense } from '../models/business-expense.model';
import { agingBuckets, inRange, openInvoices, percentChange, periodRange, previousRange, summarize } from './finance-summary';

const pay = (date: string, amount: number, method: DocumentPayment['method'] = 'efectivo'): DocumentPayment => ({
  id: `${date}-${amount}`,
  date,
  amount,
  method,
  note: '',
});

const doc = (over: Partial<BusinessDocument> = {}): BusinessDocument => {
  const payments = over.payments ?? [];
  return {
    id: 'd1',
    kind: 'factura',
    number: 1,
    code: 'FAC-0001',
    status: 'emitida',
    customerName: 'Cliente',
    issueDate: '2026-11-10',
    validUntil: '2026-11-25',
    total: 1000,
    payments,
    paid: payments.reduce((s, p) => s + p.amount, 0),
    ...over,
  } as BusinessDocument;
};

const expense = (date: string, amount: number, category: BusinessExpense['category'] = 'otros'): BusinessExpense =>
  ({ id: `${date}-${amount}-${category}`, date, amount, category, vendor: '', method: 'efectivo', note: '', createdAt: new Date(), updatedAt: new Date() }) as BusinessExpense;

describe('finanzas: períodos', () => {
  it('este mes va del 1 al último día, también en febrero bisiesto', () => {
    expect(periodRange('mes', '2026-11-26')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodRange('mes', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('el mes pasado de enero es diciembre del año anterior', () => {
    expect(periodRange('mes_pasado', '2027-01-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodRange('mes_pasado', '2026-03-05')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });

  it('los últimos 90 días incluyen hoy y los 89 anteriores', () => {
    expect(periodRange('ultimos_90', '2026-11-26')).toEqual({ from: '2026-08-29', to: '2026-11-26' });
  });

  it('el año y "todo"', () => {
    expect(periodRange('anio', '2026-11-26')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange('todo', '2026-11-26')).toEqual({ from: null, to: null });
  });

  it('los extremos del rango cuentan', () => {
    const r = { from: '2026-11-01', to: '2026-11-30' };
    expect(inRange('2026-11-01', r)).toBe(true);
    expect(inRange('2026-11-30', r)).toBe(true);
    expect(inRange('2026-10-31', r)).toBe(false);
    expect(inRange('2026-12-01', r)).toBe(false);
  });
});

describe('finanzas: comparar con el período anterior', () => {
  it('cada período se compara con el que le toca', () => {
    expect(previousRange('mes', '2026-11-26')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(previousRange('mes', '2027-01-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(previousRange('mes_pasado', '2026-11-26')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(previousRange('mes_pasado', '2027-01-15')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(previousRange('mes_pasado', '2027-02-15')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(previousRange('ultimos_90', '2026-11-26')).toEqual({ from: '2026-05-31', to: '2026-08-28' });
    expect(previousRange('anio', '2026-11-26')).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(previousRange('todo', '2026-11-26')).toBeNull();
  });

  it('los 90 días previos no se pisan con los actuales', () => {
    const now = periodRange('ultimos_90', '2026-11-26');
    const before = previousRange('ultimos_90', '2026-11-26')!;
    expect(before.to! < now.from!).toBe(true);
  });

  it('el cambio es un por ciento entero, y sin base no hay cambio que decir', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(100, 100)).toBe(0);
    expect(percentChange(10, 0)).toBeNull();
    expect(percentChange(0, 0)).toBeNull();
  });
});

describe('finanzas: resumen de caja', () => {
  const range = { from: '2026-11-01', to: '2026-11-30' };

  it('lo cobrado cuenta el día del abono, no el de la factura', () => {
    // Facturada en octubre, cobrada en noviembre: es de noviembre.
    const d = doc({ issueDate: '2026-10-20', payments: [pay('2026-11-03', 400, 'transferencia'), pay('2026-12-02', 600)] });
    const s = summarize([d], [], range);
    expect(s.collected).toBe(400);
    expect(s.paymentsCount).toBe(1);
    expect(s.invoiced).toBe(0);
  });

  it('lo facturado es el total de las facturas con fecha de emisión en el período', () => {
    const s = summarize([doc({ total: 1500 }), doc({ id: 'd2', total: 500, issueDate: '2026-10-31' })], [], range);
    expect(s.invoiced).toBe(1500);
  });

  it('una factura anulada, un borrador y una cotización no cuentan', () => {
    const paid = [pay('2026-11-05', 300)];
    const s = summarize(
      [doc({ status: 'anulada', payments: paid }), doc({ id: 'b', status: 'borrador' }), doc({ id: 'c', kind: 'cotizacion', payments: paid })],
      [],
      range,
    );
    expect(s.collected).toBe(0);
    expect(s.invoiced).toBe(0);
  });

  it('la utilidad es lo cobrado menos lo gastado, y puede ser negativa', () => {
    const d = doc({ payments: [pay('2026-11-05', 1000)] });
    expect(summarize([d], [expense('2026-11-06', 300)], range).net).toBe(700);
    expect(summarize([d], [expense('2026-11-06', 1500), expense('2026-10-01', 9999)], range).net).toBe(-500);
  });

  it('agrupa lo cobrado por método y lo gastado por categoría, de mayor a menor', () => {
    const d = doc({ payments: [pay('2026-11-02', 100, 'efectivo'), pay('2026-11-03', 700, 'transferencia'), pay('2026-11-04', 50, 'efectivo')] });
    const s = summarize([d], [expense('2026-11-05', 200, 'alquiler'), expense('2026-11-06', 900, 'repuestos'), expense('2026-11-07', 100, 'alquiler')], range);

    expect(s.collectedByMethod).toEqual([
      { method: 'transferencia', amount: 700 },
      { method: 'efectivo', amount: 150 },
    ]);
    expect(s.expensesByCategory).toEqual([
      { category: 'repuestos', amount: 900 },
      { category: 'alquiler', amount: 300 },
    ]);
  });

  it('suma en centavos sin arrastrar errores de punto flotante', () => {
    const s = summarize([], [expense('2026-11-01', 0.1), expense('2026-11-02', 0.2)], range);
    expect(s.expenses).toBe(0.3);
  });

  it('con "todo" entra todo', () => {
    const d = doc({ payments: [pay('2019-01-01', 50)] });
    expect(summarize([d], [expense('2020-05-05', 20)], { from: null, to: null })).toMatchObject({ collected: 50, expenses: 20, net: 30 });
  });
});

describe('finanzas: cuentas por cobrar', () => {
  const today = '2026-11-26';

  const set = [
    doc({ id: 'a', code: 'FAC-0001', validUntil: '2026-12-05', total: 100 }), // al día
    doc({ id: 'b', code: 'FAC-0002', validUntil: '2026-11-16', total: 200 }), // 10 días
    doc({ id: 'c', code: 'FAC-0003', validUntil: '2026-10-17', total: 300, payments: [pay('2026-10-20', 50)] }), // 40 días, saldo 250
    doc({ id: 'd', code: 'FAC-0004', validUntil: '2026-08-01', total: 400 }), // 117 días
    doc({ id: 'e', status: 'pagada', total: 999, payments: [pay('2026-11-01', 999)] }),
    doc({ id: 'f', status: 'anulada', total: 888 }),
  ];

  it('reparte el saldo en los cuatro tramos, siempre presentes', () => {
    const buckets = agingBuckets(set, today);
    expect(buckets.map((b) => [b.id, b.count, b.total])).toEqual([
      ['al_dia', 1, 100],
      ['d1_30', 1, 200],
      ['d31_60', 1, 250],
      ['d61_mas', 1, 400],
    ]);
    expect(agingBuckets([], today).map((b) => b.total)).toEqual([0, 0, 0, 0]);
  });

  it('lista solo las que tienen saldo, las más atrasadas primero', () => {
    expect(openInvoices(set, today).map((d) => d.id)).toEqual(['d', 'c', 'b', 'a']);
  });
});
