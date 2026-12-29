import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of, throwError } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { RecurringExpenseRow } from '../../core/supabase/database.types';
import { translateDbError, unwrap } from '../../core/supabase/supabase-error';
import { RecurringDraft, RecurringExpense } from '../models/business-expense.model';
import { validateRecurringDraft } from '../utils/recurring-expenses';
import { round2 } from '../utils/document-totals';
import { assertTouched } from './admin.service';

/** Una sola cadena literal: ver `PRODUCT_COLUMNS` en `product.service.ts`. */
const RECURRING_COLUMNS = 'id, name, amount, category, vendor, method, day_of_month, is_active, created_by, created_at, updated_at';

const MOCK_STORAGE_KEY = 'x-autohub.recurring-expenses';

export function toRecurringExpense(row: RecurringExpenseRow): RecurringExpense {
  return {
    id: row.id,
    name: row.name,
    amount: Number(row.amount),
    category: row.category,
    vendor: row.vendor,
    method: row.method,
    dayOfMonth: row.day_of_month,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

/**
 * Las plantillas de gastos fijos desde el panel (`/admin/finanzas`). Solo un admin las lee y escribe (RLS, 0071). Una plantilla
 * no crea gastos sola: los genera el panel cuando se pide (`pendingRecurring`). En modo simulado viven en `localStorage`.
 */
@Injectable({ providedIn: 'root' })
export class RecurringExpenseService {
  private readonly supabase = inject(SupabaseService);

  /** Por día del mes y nombre. */
  list(): Observable<RecurringExpense[]> {
    if (this.supabase.shouldUseMockData()) {
      return of(this.readMock().sort(byDay));
    }

    return from(this.supabase.db.from('recurring_expenses').select(RECURRING_COLUMNS).order('day_of_month').order('name')).pipe(
      map((res) => unwrap(res).map(toRecurringExpense)),
    );
  }

  save(draft: RecurringDraft): Observable<RecurringExpense> {
    const invalid = validateRecurringDraft(draft);
    if (invalid) return throwError(() => new Error(invalid));

    const fields = {
      name: draft.name.trim(),
      amount: round2(draft.amount),
      category: draft.category,
      vendor: draft.vendor.trim(),
      method: draft.method,
      day_of_month: draft.dayOfMonth,
      is_active: draft.isActive,
    };

    if (this.supabase.shouldUseMockData()) {
      const all = this.readMock();
      const previous = all.find((r) => r.id === draft.id);
      const now = new Date();
      const saved: RecurringExpense = {
        id: previous?.id ?? `mock-r-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        name: fields.name,
        amount: fields.amount,
        category: fields.category,
        vendor: fields.vendor,
        method: fields.method,
        dayOfMonth: fields.day_of_month,
        isActive: fields.is_active,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      };
      this.writeMock(previous ? all.map((r) => (r.id === saved.id ? saved : r)) : [...all, saved]);
      return of(saved);
    }

    const request =
      draft.id === null
        ? this.supabase.db.from('recurring_expenses').insert(fields).select(RECURRING_COLUMNS).single()
        : this.supabase.db.from('recurring_expenses').update(fields).eq('id', draft.id).select(RECURRING_COLUMNS).single();

    return from(request).pipe(
      map((res) => {
        if (res.error) throw new Error(translateDbError(res.error));
        return toRecurringExpense(res.data);
      }),
    );
  }

  /** Borra la plantilla. Los gastos que ya salieron de ella se quedan. */
  delete(template: RecurringExpense): Observable<void> {
    if (this.supabase.shouldUseMockData()) {
      this.writeMock(this.readMock().filter((r) => r.id !== template.id));
      return of(undefined);
    }

    return from(this.supabase.db.from('recurring_expenses').delete().eq('id', template.id).select('id')).pipe(
      map((res) => assertTouched(unwrap(res))),
    );
  }

  // --- Modo simulado -------------------------------------------------------

  private readMock(): RecurringExpense[] {
    try {
      const raw = localStorage.getItem(MOCK_STORAGE_KEY);
      if (!raw) return [];
      return (JSON.parse(raw) as RecurringExpense[]).map((r) => ({ ...r, createdAt: new Date(r.createdAt), updatedAt: new Date(r.updatedAt) }));
    } catch {
      return [];
    }
  }

  private writeMock(templates: RecurringExpense[]): void {
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(templates));
    } catch {
      // Modo privado o storage lleno: el modo simulado no persiste, el resto sigue.
    }
  }
}

const byDay = (a: RecurringExpense, b: RecurringExpense): number => a.dayOfMonth - b.dayOfMonth || a.name.localeCompare(b.name, 'es');
