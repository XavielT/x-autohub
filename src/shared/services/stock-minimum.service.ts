import { Injectable, inject } from '@angular/core';
import { Observable, defer, from, map, of, throwError } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { translateDbError, unwrap } from '../../core/supabase/supabase-error';
import { StockMinimum } from '../utils/restock';

const MOCK_STORAGE_KEY = 'x-autohub.stock-minimums';

const key = (partId: number, variantId: number | null): string => `${partId}:${variantId ?? ''}`;

/**
 * El mínimo de stock propio de cada pieza u opción ("Por reponer", `/admin/compras`). Solo un admin los lee y escribe (RLS, 0076).
 * Sin fila = vale el mínimo general; volver al general es borrar la fila. En modo simulado viven en `localStorage`.
 */
@Injectable({ providedIn: 'root' })
export class StockMinimumService {
  private readonly supabase = inject(SupabaseService);

  list(): Observable<StockMinimum[]> {
    if (this.supabase.shouldUseMockData()) return of(this.readMock());

    return from(this.supabase.db.from('stock_minimums').select('part_id, variant_id, minimum')).pipe(
      map((res) => unwrap(res).map((r) => ({ partId: r.part_id, variantId: r.variant_id, minimum: r.minimum }))),
    );
  }

  /** Fija el mínimo de una pieza u opción; con \`null\` lo quita y la pieza vuelve al general. */
  set(partId: number, variantId: number | null, minimum: number | null): Observable<void> {
    if (minimum !== null && (!Number.isInteger(minimum) || minimum < 0 || minimum > 999)) {
      return throwError(() => new Error('El mínimo es un número entero de 0 a 999.'));
    }

    if (this.supabase.shouldUseMockData()) {
      const rest = this.readMock().filter((m) => key(m.partId, m.variantId) !== key(partId, variantId));
      this.writeMock(minimum === null ? rest : [...rest, { partId, variantId, minimum }]);
      return of(undefined);
    }

    return defer(async () => {
      const db = this.supabase.db;
      const line = <T extends { eq(c: string, v: number): T; is(c: string, v: null): T }>(q: T): T =>
        variantId === null ? q.eq('part_id', partId).is('variant_id', null) : q.eq('part_id', partId).eq('variant_id', variantId);

      if (minimum === null) {
        const res = await line(db.from('stock_minimums').delete());
        if (res.error) throw new Error(translateDbError(res.error));
        return;
      }

      // Una fila por pieza u opción (el índice único de la base lo respalda): se actualiza la que hay, y si no hay, se crea.
      const updated = await line(db.from('stock_minimums').update({ minimum })).select('id');
      if (updated.error) throw new Error(translateDbError(updated.error));
      if ((updated.data ?? []).length > 0) return;

      const created = await db.from('stock_minimums').insert({ part_id: partId, variant_id: variantId, minimum });
      if (created.error) throw new Error(translateDbError(created.error));
    });
  }

  // --- Modo simulado -------------------------------------------------------

  private readMock(): StockMinimum[] {
    try {
      const raw = localStorage.getItem(MOCK_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StockMinimum[]) : [];
    } catch {
      return [];
    }
  }

  private writeMock(list: StockMinimum[]): void {
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Modo privado o storage lleno: el modo simulado no persiste, el resto sigue.
    }
  }
}
