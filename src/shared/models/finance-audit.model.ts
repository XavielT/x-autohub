export type AuditEntity = 'documento' | 'gasto';

export type AuditAction =
  | 'creado'
  | 'estado'
  | 'total'
  | 'abono_registrado'
  | 'abono_quitado'
  | 'borrado'
  | 'gasto_creado'
  | 'gasto_cambiado'
  | 'gasto_borrado';

/** Un cambio en el dinero del negocio: una cotización, una factura o un gasto (migración 0077). Solo se lee. */
export interface FinanceAuditEntry {
  id: number;
  at: Date;
  /** Quién lo hizo, tal como se llamaba entonces. Vacío si lo hizo un proceso sin sesión. */
  actorName: string;
  entity: AuditEntity;
  entityId: string;
  /** `FAC-0003`; vacío para un gasto. */
  code: string;
  action: AuditAction;
  /** La frase ya escrita: "Quitó el abono de RD$ 400.00 del 2026-12-05 de FAC-0003.". */
  summary: string;
}
