import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { unwrap } from '../../core/supabase/supabase-error';
import { FinanceAuditEntry } from '../models/finance-audit.model';

/** Lo que se lee de cada fila: una sola cadena literal para que el tipo de la fila se infiera (ver CLAUDE.md). */
const COLUMNS = 'id, at, actor_name, entity, entity_id, code, action, summary';

/**
 * El registro de cambios en el dinero (cotizaciones, facturas y gastos). Solo un admin lo lee (RLS, 0077) y solo lo escriben los
 * triggers de la base: aquí no hay forma de agregar, editar ni borrar. En modo simulado no hay base ni triggers, así que está vacío.
 */
@Injectable({ providedIn: 'root' })
export class FinanceAuditService {
  private readonly supabase = inject(SupabaseService);

  /** Lo último primero. Con `entityId`, solo la historia de ese documento o gasto. */
  list(options: { entityId?: string; limit?: number } = {}): Observable<FinanceAuditEntry[]> {
    if (this.supabase.shouldUseMockData()) return of([]);

    let query = this.supabase.db.from('finance_audit').select(COLUMNS).order('at', { ascending: false }).order('id', { ascending: false });
    if (options.entityId) query = query.eq('entity_id', options.entityId);
    query = query.limit(options.limit ?? 50);

    return from(query).pipe(
      map((res) =>
        unwrap(res).map((r) => ({
          id: r.id,
          at: new Date(r.at),
          actorName: r.actor_name,
          entity: r.entity,
          entityId: r.entity_id,
          code: r.code,
          action: r.action,
          summary: r.summary,
        })),
      ),
    );
  }
}
