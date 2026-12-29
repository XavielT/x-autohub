import { BusinessDocument, DocumentPayment } from '../models/business-document.model';
import { BusinessExpense } from '../models/business-expense.model';
import { buildFinancePdf, csvCell, financeCsv, movements } from './finance-export';
import { agingBuckets, summarize } from './finance-summary';

const pay = (date: string, amount: number, note = ''): DocumentPayment => ({ id: `${date}${amount}`, date, amount, method: 'transferencia', note });
const factura = (over: Partial<BusinessDocument> = {}) =>
  ({ id: 'f', kind: 'factura', code: 'FAC-0001', status: 'pagada', customerName: 'José Muñoz', issueDate: '2026-11-02', validUntil: null, total: 1500, paid: 1500, payments: [pay('2026-11-05', 1500, 'ref 99')], ...over }) as BusinessDocument;
const gasto = (date: string, amount: number, over: Partial<BusinessExpense> = {}) =>
  ({ id: `${date}${amount}`, date, amount, category: 'repuestos', vendor: 'Autopartes', method: 'efectivo', note: 'F-12', createdAt: new Date(), updatedAt: new Date(), ...over }) as BusinessExpense;

const range = { from: '2026-11-01', to: '2026-11-30' };
const text = (bytes: Uint8Array) => String.fromCharCode(...bytes);

describe('finanzas: exportar', () => {
  it('una celda con coma, comillas o salto de línea se entrecomilla', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('dijo "hola"')).toBe('"dijo ""hola"""');
    expect(csvCell('línea\nnueva')).toBe('"línea\nnueva"');
    expect(csvCell(12.5)).toBe('12.5');
  });

  it('un texto que empezaría una fórmula en Excel se neutraliza', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('+1809')).toBe("'+1809");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell(-5)).toBe('-5');
  });

  it('los movimientos mezclan cobros y gastos del período, del más viejo al más nuevo, sin lo anulado', () => {
    const rows = movements(
      [factura(), factura({ id: 'x', status: 'anulada' }), factura({ id: 'y', payments: [pay('2026-12-01', 10)] })],
      [gasto('2026-11-03', 200), gasto('2026-10-31', 999)],
      range,
    );

    expect(rows.map((r) => [r.date, r.type, r.income, r.outgo])).toEqual([
      ['2026-11-03', 'Gasto', null, 200],
      ['2026-11-05', 'Cobro', 1500, null],
    ]);
    expect(rows[1]).toMatchObject({ concept: 'FAC-0001 · José Muñoz', detail: 'ref 99', method: 'Transferencia' });
    expect(rows[0]).toMatchObject({ concept: 'Repuestos y mercancía', detail: 'Autopartes · F-12' });
  });

  it('el CSV lleva BOM, encabezado, totales y utilidad, y suma igual que el resumen', () => {
    const docs = [factura()];
    const exps = [gasto('2026-11-03', 200.5)];
    const csv = financeCsv(movements(docs, exps, range));
    const lines = csv.trimEnd().split('\r\n');

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toBe('\uFEFFFecha,Tipo,Concepto,Detalle,Método,Entrada RD$,Salida RD$');
    expect(lines[1]).toBe('2026-11-03,Gasto,Repuestos y mercancía,Autopartes · F-12,Efectivo,,200.50');
    expect(lines.at(-2)).toBe(',Total,,,,1500.00,200.50');
    expect(lines.at(-1)).toBe(',Utilidad,,,,1299.50,');
    expect(summarize(docs, exps, range).net).toBe(1299.5);
  });

  it('el PDF es válido, con tildes, sus cifras y la xref bien apuntada', () => {
    const docs = [factura()];
    const exps = [gasto('2026-11-03', 200.5)];
    const summary = summarize(docs, exps, range);
    const pdf = text(
      buildFinancePdf({ periodLabel: 'Este mes', range, summary, receivable: 800, overdue: 300, aging: agingBuckets([], '2026-11-26'), date: new Date(2026, 10, 27) }),
    );

    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf).toContain('(Utilidad)');
    expect(pdf).toContain('RD$ 1,299.50');
    expect(pdf).toContain('Repuestos y mercanc\xeda \\(100 %\\)');
    expect(pdf).toContain('RD$ 300.00');

    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    const rows = pdf.slice(xref).split('\n').slice(3).filter((l) => /^\d{10} 00000 n/.test(l));
    rows.forEach((row, i) => expect(pdf.slice(Number(row.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it('la pérdida sale como "Pérdida" y un historial largo pasa a una segunda hoja', () => {
    const many = Array.from({ length: 10 }, (_, i) => gasto('2026-11-03', 10 + i, { category: (['repuestos', 'herramientas', 'alquiler', 'servicios', 'nomina', 'transporte', 'marketing', 'impuestos', 'comisiones', 'otros'] as const)[i] }));
    const summary = summarize([], many, range);
    const pdf = text(buildFinancePdf({ periodLabel: 'Este mes', range, summary, receivable: 0, overdue: 0, aging: agingBuckets([], '2026-11-26') }));

    expect(pdf).toContain('(P\xe9rdida)');
    expect(pdf).toMatch(/\/Count [12]/);
  });
});
