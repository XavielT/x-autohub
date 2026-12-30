import { AdminAppointmentModel, ServiceCategory, ServiceModel } from '../models/service.model';
import { BusinessCustomer, DocumentDraft, TemplateId } from '../models/business-document.model';
import { blankLine, draftFromTemplate } from './document-templates';
import { digitsOnly } from './phone';

/** Qué plantilla de cotización le toca a cada categoría de servicio. */
const TEMPLATE_BY_CATEGORY: Record<ServiceCategory, TemplateId> = {
  instalacion: 'instalacion',
  mantenimiento: 'mantenimiento',
  mecanica: 'mecanica',
  electrico: 'electrica',
  aire_acondicionado: 'mecanica',
  diagnostico: 'chequeo',
};

export interface QuoteFromAppointment {
  draft: DocumentDraft;
  /** Un aviso para quien revisa: de dónde salió el precio, o que falta ponerlo. */
  note: string;
}

/** Los últimos 10 dígitos de un teléfono: "809-555-0101" y "+1 (809) 555 0101" son el mismo. */
export const phoneKey = (phone: string): string => digitsOnly(phone).slice(-10);

/** El cliente guardado que tiene ese teléfono, si hay uno (y solo uno: con dos coincidencias no se adivina). */
export function customerByPhone(customers: readonly BusinessCustomer[], phone: string): BusinessCustomer | null {
  const key = phoneKey(phone);
  if (key.length < 10) return null;
  const found = customers.filter((c) => phoneKey(c.phone) === key);
  return found.length === 1 ? found[0] : null;
}

/**
 * La cotización de un trabajo agendado: el cliente, su teléfono y el vehículo salen de la cita, y la línea es el servicio.
 * El precio NO se inventa: si el servicio trae un "desde RD$ X" se usa ese (es un piso, no un precio final: el aviso lo dice) y si
 * es "a cotizar" la línea queda "a determinar". Las notas del cliente pasan a las notas del documento para que no se pierdan.
 */
export function quoteFromAppointment(appointment: AdminAppointmentModel, service: ServiceModel | null, today: string): QuoteFromAppointment {
  const template = service ? TEMPLATE_BY_CATEGORY[service.category] : 'general';
  const draft = draftFromTemplate(template, 'cotizacion', today);
  const title = service?.title ?? appointment.serviceTitle;
  const priced = service?.priceFrom != null && service.priceFrom > 0;

  draft.customerName = appointment.contactName;
  draft.customerPhone = appointment.contactPhone;
  draft.vehicle = { ...draft.vehicle, text: appointment.vehicleText ?? '' };
  draft.items = [blankLine('servicio', title, 1, priced ? service!.priceFrom! : 0, draft.items[0]?.section ?? '', !priced)];
  if (appointment.notes?.trim()) draft.notes = `Pedido del cliente: ${appointment.notes.trim()}\n\n${draft.notes}`.trim();

  const note = priced
    ? `El precio de «${title}» es el «desde» del servicio: ajústalo a lo que de verdad cuesta este trabajo.`
    : `«${title}» se cotiza: la línea quedó «a determinar». Ponle su precio antes de enviarla.`;
  return { draft, note };
}
