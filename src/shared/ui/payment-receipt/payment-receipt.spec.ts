import { TestBed } from '@angular/core/testing';
import { PaymentReceipt } from './payment-receipt';
import { BusinessDocument, EMPTY_BUSINESS_PROFILE } from '../../models/business-document.model';
import { receiptOf } from '../../utils/document-payments';

const pay = (id: string, date: string, amount: number) => ({ id, date, amount, method: 'efectivo' as const, note: '' });

function doc(): BusinessDocument {
  const now = new Date();
  return {
    id: 'd', kind: 'factura', number: 3, code: 'FAC-0003', template: 'diagnostico', status: 'emitida', customerName: 'Ana',
    customerPhone: '', customerEmail: '', customerRnc: '', customerId: null, vehicle: { text: '', plate: '', mileage: '', vin: '', verdict: '' },
    extraVehicles: [], issueDate: '2026-12-01', validUntil: null, items: [{ uid: 'x', section: '', tbd: false, kind: 'servicio', description: 'Trabajo', quantity: 1, unitPrice: 3000 }], discountType: 'amount', discountValue: 0, applyItbis: false, itbisRate: 18,
    paid: 2000, payments: [pay('b', '2026-12-20', 1000), pay('a', '2026-12-10', 1000)], notes: '', terms: '', sourceId: null,
    subtotal: 3000, itbis: 0, total: 3000, createdAt: now, updatedAt: now,
  } as unknown as BusinessDocument;
}

describe('recibo de un abono', () => {
  it('el saldo sale de los abonos hasta ese, del más viejo al más nuevo', () => {
    expect(receiptOf(3000, doc().payments, 'a')).toMatchObject({ number: 1, paidBefore: 0, paidAfter: 1000, balanceAfter: 2000 });
    expect(receiptOf(3000, doc().payments, 'b')).toMatchObject({ number: 2, paidBefore: 1000, paidAfter: 2000, balanceAfter: 1000 });
    expect(receiptOf(3000, doc().payments, 'zz')).toBeNull();
  });

  it('se pinta con su número, el monto y lo que falta', () => {
    const fixture = TestBed.createComponent(PaymentReceipt);
    fixture.componentRef.setInput('doc', doc());
    fixture.componentRef.setInput('code', 'FAC-0003');
    fixture.componentRef.setInput('paymentId', 'b');
    fixture.componentRef.setInput('profile', EMPTY_BUSINESS_PROFILE);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Recibo de pago');
    expect(text).toContain('FAC-0003-2');
    expect(text).toContain('1,000.00');
    expect(text).toContain('Pendiente por cobrar');
  });
});
