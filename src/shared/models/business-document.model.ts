import { DiscountType } from '../utils/document-totals';

export type DocumentKind = 'cotizacion' | 'factura';

export type DocumentStatus = 'borrador' | 'enviada' | 'aceptada' | 'rechazada' | 'emitida' | 'pagada' | 'anulada';

/** Qué es cada línea: sirve para agruparlas en el documento (mano de obra aparte de repuestos). */
export type LineKind = 'mano_de_obra' | 'repuesto' | 'servicio' | 'producto' | 'otro';

export type TemplateId =
  | 'mecanica'
  | 'electrica'
  | 'mantenimiento'
  | 'instalacion'
  | 'chequeo'
  | 'precompra'
  | 'venta'
  | 'general';

/** El resultado de una revisión pre-compra. Vacío = todavía sin dictamen. */
export type Verdict = '' | 'aprobado' | 'observaciones' | 'rechazado';

export const VERDICT_LABELS: Record<Exclude<Verdict, ''>, string> = {
  aprobado: 'Visto bueno: el vehículo está en buen estado',
  observaciones: 'Con observaciones: ver las notas',
  rechazado: 'No recomendado para la compra',
};

export const LINE_KIND_LABELS: Record<LineKind, string> = {
  mano_de_obra: 'Mano de obra',
  repuesto: 'Repuesto',
  servicio: 'Servicio',
  producto: 'Producto',
  otro: 'Otro',
};

export const KIND_LABELS: Record<DocumentKind, string> = { cotizacion: 'Cotización', factura: 'Factura' };

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada',
  aceptada: 'Aceptada',
  rechazada: 'Rechazada',
  emitida: 'Emitida',
  pagada: 'Pagada',
  anulada: 'Anulada',
};

/** Los estados que tienen sentido para cada tipo de documento. */
export const STATUSES_BY_KIND: Record<DocumentKind, readonly DocumentStatus[]> = {
  cotizacion: ['borrador', 'enviada', 'aceptada', 'rechazada', 'anulada'],
  factura: ['borrador', 'emitida', 'pagada', 'anulada'],
};

/** Cómo se pagó un abono. */
export type PaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta' | 'cheque' | 'otro';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  cheque: 'Cheque',
  otro: 'Otro',
};

/** Un abono de una factura: cuándo se pagó, cuánto, cómo, y una nota (el número de la transferencia, por ejemplo). */
export interface DocumentPayment {
  id: string;
  /** `YYYY-MM-DD`. */
  date: string;
  amount: number;
  method: PaymentMethod;
  note: string;
}

export interface DocumentLine {
  /** Solo para el `track` de la lista en el formulario; no se guarda. */
  uid: string;
  /** Título de la sección a la que pertenece ('' = sin sección). Lo elige quien arma el documento. */
  section: string;
  kind: LineKind;
  description: string;
  quantity: number;
  unitPrice: number;
  /** "A determinar": todavía no se sabe qué es ni cuánto cuesta (una falla por descubrir). No suma al total. */
  tbd: boolean;
  /**
   * A qué vehículo del documento va esta línea: 0 es el principal, 1 en adelante los extra (`extraVehicles`).
   * Sin valor = general (no es de un vehículo en particular). Cada vehículo se factura aparte, con su subtotal.
   */
  vehicle?: number;
}

/**
 * Lo que elige el selector de vehículo (marca → modelo → año del catálogo): el texto ya armado y los ids para volver
 * a mostrar lo elegido. Sin ids es un vehículo escrito a mano.
 */
export interface VehicleSelection {
  text: string;
  /** La marca y el modelo por separado (los que se guardan donde hay campos aparte, como Auto Hub). */
  makeName?: string;
  modelName?: string;
  makeId: number | null;
  modelId: number | null;
  /** El modelo escrito, cuando la marca no tiene modelos cargados. */
  modelText: string;
  year: number | null;
}

/** Un vehículo de un cliente, tal como se recuerda para sus próximos documentos. */
export interface CustomerVehicle extends Partial<Omit<VehicleSelection, 'text'>> {
  /** Solo para el formulario: identifica la fila para que su selector no se mezcle al quitar otra. No se guarda. */
  uid?: string;
  text: string;
  plate: string;
  mileage: string;
  vin: string;
}

export interface DocumentVehicle extends Partial<Omit<VehicleSelection, 'text'>> {
  /** "Volkswagen Jetta 2012". */
  text: string;
  plate: string;
  mileage: string;
  /** Chasis (VIN). Solo en las plantillas de revisión. */
  vin: string;
  /** Dictamen de la revisión pre-compra. */
  verdict: Verdict;
}

/** Un documento guardado. */
export interface BusinessDocument {
  id: string;
  kind: DocumentKind;
  number: number;
  /** `COT-0007`. */
  code: string;
  template: TemplateId;
  status: DocumentStatus;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  /** RNC o cédula del cliente, si lo da. */
  customerRnc: string;
  /** El cliente de la tabla al que pertenece (nulo si se borró). El documento guarda su propia copia de los datos. */
  customerId: string | null;
  vehicle: DocumentVehicle;
  /** Otros vehículos del mismo documento (el principal es `vehicle`). Se guardan dentro del jsonb `vehicle`, en `more`. */
  extraVehicles?: DocumentVehicle[];
  /** `YYYY-MM-DD`. */
  issueDate: string;
  validUntil: string | null;
  items: DocumentLine[];
  discountType: DiscountType;
  discountValue: number;
  applyItbis: boolean;
  itbisRate: number;
  /** Lo cobrado: la suma de los abonos (lo calcula la base al guardar). */
  paid: number;
  /** Los abonos de una factura, con su fecha. */
  payments: DocumentPayment[];
  notes: string;
  terms: string;
  sourceId: string | null;
  /** Números de las cuentas que salen en la factura. `null` o ausente = todas; lista vacía = ninguna. */
  bankNumbers?: string[] | null;
  subtotal: number;
  itbis: number;
  total: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Un documento mientras se edita. `id` nulo = uno nuevo. */
export type DocumentDraft = Omit<
  BusinessDocument,
  'id' | 'number' | 'code' | 'subtotal' | 'itbis' | 'total' | 'createdAt' | 'updatedAt'
> & { id: string | null };

/** Los datos de quien emite (X AutoHub), que salen en el encabezado de cada documento. Ajuste `business_profile`. */
export interface BusinessProfile {
  legalName: string;
  rnc: string;
  phone: string;
  email: string;
  address: string;
  /** Línea final del documento: "Gracias por confiar en X AutoHub". */
  footer: string;
}

export const EMPTY_BUSINESS_PROFILE: BusinessProfile = {
  legalName: 'X AutoHub',
  rnc: '',
  phone: '',
  email: '',
  address: '',
  footer: 'Gracias por confiar en X AutoHub.',
};

/** Un cliente de X AutoHub (tabla `business_customers`, migración 0065). */
export interface BusinessCustomer {
  id: string;
  name: string;
  phone: string;
  email: string;
  /** RNC o cédula. */
  rnc: string;
  address: string;
  notes: string;
  vehicles: CustomerVehicle[];
  createdAt: Date;
  updatedAt: Date;
}

/** Un cliente mientras se edita. `id` nulo = uno nuevo. */
export type CustomerDraft = Omit<BusinessCustomer, 'id' | 'createdAt' | 'updatedAt'> & { id: string | null };
