import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { provideRouter } from '@angular/router';

import { AdminDinero } from './admin-dinero';
import { BusinessDocumentService } from '../../../../shared/services/business-document.service';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { SupplierService } from '../../../../shared/services/supplier.service';
import { draftFromTemplate } from '../../../../shared/utils/document-templates';
import { addDaysIso, todayIso } from '../../../../shared/utils/document-totals';

describe('AdminDinero (franja de dinero pendiente)', () => {
  const today = todayIso();

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });
  afterEach(() => localStorage.clear());

  async function montar() {
    const fixture = TestBed.createComponent(AdminDinero);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('sin nada pendiente no pinta la franja', async () => {
    const { el } = await montar();
    expect(el.textContent?.trim()).toBe('');
  });

  it('muestra por cobrar, vencido, por facturar y por pagar con sus enlaces', async () => {
    const documents = TestBed.inject(BusinessDocumentService);
    const factura = draftFromTemplate('mecanica', 'factura', today);
    factura.customerName = 'Ana';
    factura.items[0].description = 'Trabajo';
    factura.items[0].unitPrice = 1000;
    factura.status = 'emitida';
    factura.validUntil = addDaysIso(today, -5);
    await firstValueFrom(documents.save(factura));
    const cot = draftFromTemplate('mecanica', 'cotizacion', today);
    cot.customerName = 'Luis';
    cot.items[0].description = 'Trabajo';
    cot.items[0].unitPrice = 2500;
    cot.status = 'aceptada';
    await firstValueFrom(documents.save(cot));
    const s = await firstValueFrom(TestBed.inject(SupplierService).save({ id: null, name: 'P', phone: '', rnc: '', note: '', isActive: true }));
    await firstValueFrom(TestBed.inject(PurchaseService).save({ id: null, supplierId: s.id, date: today, reference: '', items: [{ description: 'x', quantity: 1, unitCost: 400 }], status: 'pedida', note: '' }));

    const { el } = await montar();
    const text = el.textContent ?? '';

    expect(text).toContain('Por cobrar');
    expect(text).toContain('Vencido');
    expect(text).toContain('1 factura vencida');
    expect(text).toContain('Por facturar');
    expect(text).toContain('Por pagar');
    const links = [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(expect.arrayContaining(['/admin/finanzas', '/admin/compras']));
    expect(links.some((h) => h?.includes('vista=vencidas'))).toBe(true);
    expect(links.some((h) => h?.includes('vista=porFacturar'))).toBe(true);
  });
});
