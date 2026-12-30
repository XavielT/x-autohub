import { AdminAppointmentModel, ServiceModel } from '../models/service.model';
import { BusinessCustomer } from '../models/business-document.model';
import { customerByPhone, phoneKey, quoteFromAppointment } from './appointment-quote';

const appointment = (over: Partial<AdminAppointmentModel> = {}): AdminAppointmentModel =>
  ({ id: 'a1', number: 12, serviceId: 3, serviceTitle: 'Cambio de aceite', serviceSlug: 'aceite', scheduledAt: new Date(2026, 11, 20), status: 'done', vehicleText: 'Corolla 2015', statusNote: null, orderId: null, contactName: 'Ana Pérez', contactPhone: '809-555-0101', notes: 'Suena un ruido al frenar', userId: null, ...over }) as AdminAppointmentModel;

const service = (over: Partial<ServiceModel> = {}): ServiceModel => ({ id: 3, title: 'Cambio de aceite', category: 'mantenimiento', priceFrom: 1800, ...over }) as ServiceModel;

describe('quoteFromAppointment', () => {
  it('lleva el cliente, el teléfono, el vehículo y una línea con el servicio', () => {
    const { draft } = quoteFromAppointment(appointment(), service(), '2026-12-30');
    expect(draft).toMatchObject({ kind: 'cotizacion', template: 'mantenimiento', customerName: 'Ana Pérez', customerPhone: '809-555-0101' });
    expect(draft.vehicle.text).toBe('Corolla 2015');
    expect(draft.items).toHaveLength(1);
    expect(draft.items[0]).toMatchObject({ description: 'Cambio de aceite', quantity: 1, unitPrice: 1800, tbd: false });
    expect(draft.notes).toContain('Suena un ruido al frenar');
  });

  it('con "desde" avisa que el precio es un piso', () => {
    expect(quoteFromAppointment(appointment(), service(), '2026-12-30').note).toContain('desde');
  });

  it('un servicio a cotizar deja la línea "a determinar" y no inventa precio', () => {
    const { draft, note } = quoteFromAppointment(appointment(), service({ priceFrom: null }), '2026-12-30');
    expect(draft.items[0]).toMatchObject({ tbd: true, unitPrice: 0 });
    expect(note).toContain('a determinar');
  });

  it('sin el servicio (ya no existe) usa la plantilla general y el título de la cita', () => {
    const { draft } = quoteFromAppointment(appointment(), null, '2026-12-30');
    expect(draft.template).toBe('general');
    expect(draft.items[0].description).toBe('Cambio de aceite');
  });
});

describe('customerByPhone', () => {
  const customer = (id: string, phone: string) => ({ id, name: id, phone }) as BusinessCustomer;

  it('encuentra al cliente aunque el teléfono se escriba distinto', () => {
    expect(phoneKey('+1 (809) 555-0101')).toBe('8095550101');
    expect(customerByPhone([customer('a', '809 555 0101')], '+1 809-555-0101')?.id).toBe('a');
  });

  it('con dos clientes con ese teléfono o sin teléfono completo no adivina', () => {
    expect(customerByPhone([customer('a', '8095550101'), customer('b', '809-555-0101')], '8095550101')).toBeNull();
    expect(customerByPhone([customer('a', '5550101')], '5550101')).toBeNull();
  });
});
