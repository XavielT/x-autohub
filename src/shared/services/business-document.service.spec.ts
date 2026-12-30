import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { BusinessDocumentService } from './business-document.service';
import { draftFromTemplate } from '../utils/document-templates';

describe('BusinessDocumentService (modo simulado)', () => {
  let service: BusinessDocumentService;

  beforeEach(() => {
    localStorage.clear();
    service = TestBed.inject(BusinessDocumentService);
  });

  afterEach(() => localStorage.clear());

  function draft(kind: 'cotizacion' | 'factura' = 'cotizacion') {
    const d = draftFromTemplate('mecanica', kind, '2026-11-26');
    d.customerName = 'Juan Pérez';
    d.items[0].description = 'Cambio de pastillas';
    d.items[0].quantity = 2;
    d.items[0].unitPrice = 1500;
    return d;
  }

  it('guarda con consecutivo por tipo y calcula los totales', async () => {
    const a = await firstValueFrom(service.save(draft()));
    const b = await firstValueFrom(service.save(draft()));
    const f = await firstValueFrom(service.save(draft('factura')));

    expect([a.code, b.code, f.code]).toEqual(['COT-0001', 'COT-0002', 'FAC-0001']);
    expect(a.subtotal).toBe(3000);
    expect(a.total).toBe(3000);
  });

  it('guarda varios vehículos y a cuál va cada línea, y el total es la suma de todos', async () => {
    const d = draft();
    d.vehicle.text = 'Jetta 2012';
    d.extraVehicles = [
      { text: 'Civic 2015', plate: 'B222', mileage: '', vin: '', verdict: '' },
      { text: '', plate: '', mileage: '', vin: '', verdict: '' },
    ];
    d.items[0].vehicle = 0;
    d.items.push({ ...d.items[0], uid: 'x2', description: 'Diagnóstico del Civic', quantity: 1, unitPrice: 800, vehicle: 1 });

    const saved = await firstValueFrom(service.save(d));
    expect(saved.extraVehicles).toHaveLength(1);
    expect(saved.extraVehicles![0].plate).toBe('B222');
    expect(saved.items.map((i) => i.vehicle)).toEqual([0, 1]);
    expect(saved.total).toBe(3800);

    const copy = service.duplicate(saved, 'factura');
    expect(copy.extraVehicles?.[0].text).toBe('Civic 2015');
    expect(copy.items.map((i) => i.vehicle)).toEqual([0, 1]);
  });

  it('aplica ITBIS y descuento al total', async () => {
    const d = draft();
    d.applyItbis = true;
    d.discountValue = 300;
    const saved = await firstValueFrom(service.save(d));
    expect(saved.itbis).toBe(486);
    expect(saved.total).toBe(3186);
  });

  it('guardar con id actualiza el mismo documento y conserva su número', async () => {
    const first = await firstValueFrom(service.save(draft()));
    const edited = { ...draft(), id: first.id, customerName: 'Ana' };
    const second = await firstValueFrom(service.save(edited));

    expect(second.number).toBe(first.number);
    const all = await firstValueFrom(service.list());
    expect(all).toHaveLength(1);
    expect(all[0].customerName).toBe('Ana');
  });

  it('no deja guardar un documento sin cliente ni líneas', async () => {
    const d = draftFromTemplate('general', 'factura');
    await expect(firstValueFrom(service.save(d))).rejects.toThrow(/cliente/);
  });

  it('solo borra borradores; lo emitido se anula', async () => {
    const doc = await firstValueFrom(service.save(draft('factura')));
    await firstValueFrom(service.setStatus(doc, 'emitida'));
    const [issued] = await firstValueFrom(service.list());
    await expect(firstValueFrom(service.delete(issued))).rejects.toThrow(/borrador/);

    const draftDoc = await firstValueFrom(service.save(draft()));
    await firstValueFrom(service.delete(draftDoc));
    expect((await firstValueFrom(service.list())).map((d) => d.id)).toEqual([doc.id]);
  });

  describe('addPayment (cobrar sin abrir el formulario)', () => {
    const payment = (amount: number) => ({ id: `p${amount}`, date: '2026-11-26', amount, method: 'transferencia' as const, note: '' });

    async function issuedInvoice() {
      const saved = await firstValueFrom(service.save(draft('factura')));
      await firstValueFrom(service.setStatus(saved, 'emitida'));
      return (await firstValueFrom(service.list()))[0]; // total 3000
    }

    it('un abono parcial suma a lo cobrado y deja la factura emitida', async () => {
      const doc = await issuedInvoice();
      const saved = await firstValueFrom(service.addPayment(doc, payment(1000)));

      expect(saved).toMatchObject({ paid: 1000, status: 'emitida' });
      expect(saved.payments).toHaveLength(1);
    });

    it('el abono que salda la factura la pasa a Pagada y queda guardado', async () => {
      const doc = await issuedInvoice();
      const partial = await firstValueFrom(service.addPayment(doc, payment(1000)));
      const done = await firstValueFrom(service.addPayment(partial, payment(2000)));

      expect(done).toMatchObject({ paid: 3000, status: 'pagada' });
      expect((await firstValueFrom(service.list()))[0]).toMatchObject({ paid: 3000, status: 'pagada' });
    });

    it('no acepta más de lo pendiente ni un monto de cero', async () => {
      const doc = await issuedInvoice();
      await expect(firstValueFrom(service.addPayment(doc, payment(3000.01)))).rejects.toThrow(/mayor que lo pendiente/);
      await expect(firstValueFrom(service.addPayment(doc, payment(0)))).rejects.toThrow(/más de cero/);
    });

    it('"Pagada" no se escribe a mano: con saldo se rechaza, y un borrador con cobros tampoco vuelve', async () => {
      const doc = await issuedInvoice();
      await expect(firstValueFrom(service.setStatus(doc, 'pagada'))).rejects.toThrow(/cobrada por completo/);

      const partial = await firstValueFrom(service.addPayment(doc, payment(1000)));
      await expect(firstValueFrom(service.setStatus(partial, 'borrador'))).rejects.toThrow(/quita primero los abonos/);
      expect((await firstValueFrom(service.list()))[0].status).toBe('emitida');
    });

    it('al guardar, el estado de una factura sigue a su saldo', async () => {
      const doc = await issuedInvoice();
      const done = await firstValueFrom(service.addPayment(doc, payment(3000)));
      expect(done.status).toBe('pagada');

      // Emitida y ya saldada pasa sola a Pagada (aunque alguien la deje como Emitida).
      const asEmitida = await firstValueFrom(service.setStatus(done, 'emitida'));
      expect(asEmitida).toBeUndefined();
      expect((await firstValueFrom(service.list()))[0].status).toBe('pagada');

      // Si se sube el total de una Pagada, vuelve a Emitida: hay saldo otra vez.
      const raised = { ...done, items: done.items.map((i) => ({ ...i, unitPrice: 5000 })) };
      const saved = await firstValueFrom(service.save(raised));
      expect(saved).toMatchObject({ status: 'emitida', paid: 3000 });
    });

    it('solo se cobra una factura emitida: ni un borrador, ni una cotización, ni una ya saldada', async () => {
      const borrador = await firstValueFrom(service.save(draft('factura')));
      const cotizacion = await firstValueFrom(service.save(draft()));
      await expect(firstValueFrom(service.addPayment(borrador, payment(100)))).rejects.toThrow(/factura emitida/);
      await expect(firstValueFrom(service.addPayment(cotizacion, payment(100)))).rejects.toThrow(/factura emitida/);

      const doc = await issuedInvoice();
      const paid = await firstValueFrom(service.addPayment(doc, payment(3000)));
      await expect(firstValueFrom(service.addPayment(paid, payment(1)))).rejects.toThrow(/mayor que lo pendiente/);
    });
  });

  it('guarda líneas a determinar sin precio y no suman al total', async () => {
    const d = draft();
    d.items.push({ ...d.items[0], uid: 'tbd1', description: 'Pieza a determinar', unitPrice: 9999, tbd: true });
    const saved = await firstValueFrom(service.save(d));

    const tbd = saved.items.find((i) => i.description === 'Pieza a determinar')!;
    expect(tbd.tbd).toBe(true);
    expect(tbd.unitPrice).toBe(0);
    expect(saved.total).toBe(3000);
    expect((await firstValueFrom(service.list()))[0].items.filter((i) => i.tbd)).toHaveLength(1);
  });

  it('la revisión pre-compra guarda el chasis y el dictamen', async () => {
    const d = draftFromTemplate('precompra', 'factura', '2026-11-26');
    d.customerName = 'Marta';
    d.items[0].description = 'Revisión pre-compra completa';
    d.items[0].unitPrice = 3500;
    d.vehicle = { text: 'Toyota Corolla 2018', plate: '', mileage: '60,000 km', vin: 'JTDBR32E720012345', verdict: 'aprobado' };

    const saved = await firstValueFrom(service.save(d));
    expect(saved.vehicle.verdict).toBe('aprobado');
    expect(saved.vehicle.vin).toBe('JTDBR32E720012345');
    expect(saved.template).toBe('precompra');
    expect((await firstValueFrom(service.list()))[0].vehicle.verdict).toBe('aprobado');
  });

  it('convertir una cotización en factura copia los datos y apunta a su origen', async () => {
    const quote = await firstValueFrom(service.save(draft()));
    const invoice = service.duplicate(quote, 'factura');

    expect(invoice.id).toBeNull();
    expect(invoice.kind).toBe('factura');
    expect(invoice.sourceId).toBe(quote.id);
    expect(invoice.items[0].description).toBe('Cambio de pastillas');
    expect(invoice.items[0].uid).not.toBe(quote.items[0].uid);
    expect(invoice.status).toBe('borrador');
  });

  describe('cobros de una factura', () => {
    const pay = (id: string, date: string, amount: number) => ({ id, date, amount, method: 'transferencia' as const, note: 'ref ' + id });

    it('lo cobrado es la suma de los abonos, y se guardan del más viejo al más nuevo', async () => {
      const d = draft('factura');
      d.status = 'emitida';
      d.payments = [pay('b', '2026-11-20', 500), pay('a', '2026-11-05', 1000)];
      const saved = await firstValueFrom(service.save(d));

      expect(saved.paid).toBe(1500);
      expect(saved.payments.map((p) => p.id)).toEqual(['a', 'b']);
      expect(saved.payments[0]).toMatchObject({ date: '2026-11-05', amount: 1000, method: 'transferencia', note: 'ref a' });
    });

    it('una cotización no se cobra: se guarda sin abonos', async () => {
      const d = draft('cotizacion');
      d.payments = [pay('a', '2026-11-05', 1000)];
      const saved = await firstValueFrom(service.save(d));
      expect(saved.payments).toEqual([]);
      expect(saved.paid).toBe(0);
    });

    it('los abonos sobreviven a volver a abrir la factura', async () => {
      const d = draft('factura');
      d.status = 'emitida';
      d.payments = [pay('a', '2026-11-05', 700)];
      await firstValueFrom(service.save(d));
      const [doc] = await firstValueFrom(service.list());
      expect(doc.payments).toHaveLength(1);
      expect(doc.paid).toBe(700);
    });

    it('un abono de cero no se guarda', async () => {
      const d = draft('factura');
      d.status = 'emitida';
      d.payments = [pay('a', '2026-11-05', 0)];
      await expect(firstValueFrom(service.save(d))).rejects.toThrow(/mayor que cero/);
    });

    it('duplicar o convertir un documento no copia los cobros', async () => {
      const d = draft('factura');
      d.status = 'emitida';
      d.payments = [pay('a', '2026-11-05', 700)];
      const saved = await firstValueFrom(service.save(d));
      const copy = service.duplicate(saved);
      expect(copy.payments).toEqual([]);
      expect(copy.paid).toBe(0);
    });
  });
});
