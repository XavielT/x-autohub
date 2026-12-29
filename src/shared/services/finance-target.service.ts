import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of, switchMap, throwError } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { translateDbError, unwrap } from '../../core/supabase/supabase-error';
import { FINANCE_TARGET_KEYS, FinanceTargetKey, FinanceTargets } from '../models/business-expense.model';
import { round2 } from '../utils/document-totals';

const MOCK_STORAGE_KEY = 'x-autohub.finance-targets';

/**
 * Las metas de cobro y los presupuestos de gasto del mes (`/admin/finanzas`). Solo un admin las lee y escribe (RLS, 0072).
 * Sin fila = sin meta; quitar una meta es borrar su fila. En modo simulado viven en `localStorage`.
 */
@Injectable({ providedIn: 'root' })
export class FinanceTargetService {
  private readonly supabase = inject(SupabaseService);

  list(): Observable<FinanceTargets> {
    if (this.supabase.shouldUseMockData()) return of(this.readMock());

    return from(this.supabase.db.from('finance_targets').select('key, amount')).pipe(
      map((res) => {
        const out: FinanceTargets = {};
        for (const row of unwrap(res)) out[row.key] = Number(row.amount);
        return out;
      }),
    );
  }

  /**
   * Deja las metas exactamente como llegan: las que traen monto se guardan, y las que **faltan** se borran. Devuelve lo guardado.
   * Así vaciar un campo en el formulario quita la meta.
   */
  saveAll(targets: FinanceTargets): Observable<FinanceTargets> {
    const clean: FinanceTargets = {};
    for (const key of FINANCE_TARGET_KEYS) {
      const value = targets[key];
      if (value === undefined) continue;
      if (!Number.isFinite(value) || value <= 0) return throwError(() => new Error('Cada meta tiene que ser mayor que cero.'));
      clean[key] = round2(value);
    }

    if (this.supabase.shouldUseMockData()) {
      this.writeMock(clean);
      return of(clean);
    }

    const keep = Object.keys(clean) as FinanceTargetKey[];
    const clear = FINANCE_TARGET_KEYS.filter((k) => !keep.includes(k));
    const upsert$ =
      keep.length === 0
        ? of(undefined)
        : from(
            this.supabase.db.from('finance_targets').upsert(
              keep.map((key) => ({ key, amount: clean[key]! })),
              { onConflict: 'key' },
            ),
          ).pipe(
            map((res) => {
              if (res.error) throw new Error(translateDbError(res.error));
            }),
          );

    return upsert$.pipe(
      switchMap(() =>
        clear.length === 0
          ? of(undefined)
          : from(this.supabase.db.from('finance_targets').delete().in('key', clear)).pipe(
              map((res) => {
                if (res.error) throw new Error(translateDbError(res.error));
              }),
            ),
      ),
      map(() => clean),
    );
  }

  // --- Modo simulado -------------------------------------------------------

  private readMock(): FinanceTargets {
    try {
      const raw = localStorage.getItem(MOCK_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as FinanceTargets) : {};
    } catch {
      return {};
    }
  }

  private writeMock(targets: FinanceTargets): void {
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(targets));
    } catch {
      // Modo privado o storage lleno: el modo simulado no persiste, el resto sigue.
    }
  }
}

