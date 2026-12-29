import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of, throwError } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { BusinessExpenseRow } from '../../core/supabase/database.types';
import { translateDbError, unwrap } from '../../core/supabase/supabase-error';
import { BusinessExpense, ExpenseDraft } from '../models/business-expense.model';
import { validateExpenseDraft } from '../utils/expense-rules';
import { round2 } from '../utils/document-totals';
import { assertTouched } from './admin.service';

/** Una sola cadena literal: ver `PRODUCT_COLUMNS` en `product.service.ts`. */
const EXPENSE_COLUMNS = 'id, expense_date, amount, category, vendor, method, note, recurring_id, created_by, created_at, updated_at';

const MOCK_STORAGE_KEY = 'x-autohub.business-expenses';

export function toBusinessExpense(row: BusinessExpenseRow): BusinessExpense {
  return {
    id: row.id,
    date: row.expense_date,
    amount: Number(row.amount),
    category: row.category,
    vendor: row.vendor,
    method: row.method,
    note: row.note,
    recurringId: row.recurring_id,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

/**
 * Los gastos del negocio desde el panel (`/admin/finanzas`): crear, editar y borrar. Solo un admin los lee y escribe
 * (RLS, 0070). En modo simulado viven en `localStorage`, como los documentos y los clientes.
 */
@Injectable({ providedIn: 'root' })
export class BusinessExpenseService {
  private readonly supabase = inject(SupabaseService);

  /** Del más reciente al más viejo (por la fecha del gasto y, a igual fecha, por cuándo se anotó). */
  list(): Observable<BusinessExpense[]> {
    if (this.supabase.shouldUseMockData()) {
      return of(this.readMock().sort(newestFirst));
    }

    return from(
      this.supabase.db
        .from('business_expenses')
        .select(EXPENSE_COLUMNS)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ).pipe(map((res) => unwrap(res).map(toBusinessExpense)));
  }

  /** Crea o actualiza (según `draft.id`). Devuelve el gasto guardado. */
  save(draft: ExpenseDraft): Observable<BusinessExpense> {
    const invalid = validateExpenseDraft(draft);
    if (invalid) return throwError(() => new Error(invalid));

    const fields = {
      expense_date: draft.date,
      amount: round2(draft.amount),
      category: draft.category,
      vendor: draft.vendor.trim(),
      method: draft.method,
      note: draft.note.trim(),
    };

    if (this.supabase.shouldUseMockData()) {
      const all = this.readMock();
      const previous = all.find((e) => e.id === draft.id);
      const now = new Date();
      const saved: BusinessExpense = {
        id: previous?.id ?? `mock-e-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        date: fields.expense_date,
        amount: fields.amount,
        category: fields.category,
        vendor: fields.vendor,
        method: fields.method,
        note: fields.note,
        recurringId: previous ? previous.recurringId : (draft.recurringId ?? null),
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      };
      this.writeMock(previous ? all.map((e) => (e.id === saved.id ? saved : e)) : [...all, saved]);
      return of(saved);
    }

    const request =
      draft.id === null
        ? this.supabase.db
            .from('business_expenses')
            .insert({ ...fields, ...(draft.recurringId && { recurring_id: draft.recurringId }) })
            .select(EXPENSE_COLUMNS)
            .single()
        : this.supabase.db.from('business_expenses').update(fields).eq('id', draft.id).select(EXPENSE_COLUMNS).single();

    return from(request).pipe(
      map((res) => {
        if (res.error) throw new Error(translateDbError(res.error));
        return toBusinessExpense(res.data);
      }),
    );
  }

  delete(expense: BusinessExpense): Observable<void> {
    if (this.supabase.shouldUseMockData()) {
      this.writeMock(this.readMock().filter((e) => e.id !== expense.id));
      return of(undefined);
    }

    return from(this.supabase.db.from('business_expenses').delete().eq('id', expense.id).select('id')).pipe(
      map((res) => assertTouched(unwrap(res))),
    );
  }

  // --- Modo simulado -------------------------------------------------------

  private readMock(): BusinessExpense[] {
    try {
      const raw = localStorage.getItem(MOCK_STORAGE_KEY);
      if (!raw) return [];
      return (JSON.parse(raw) as BusinessExpense[]).map((e) => ({
        ...e,
        recurringId: e.recurringId ?? null,
        createdAt: new Date(e.createdAt),
        updatedAt: new Date(e.updatedAt),
      }));
    } catch {
      return [];
    }
  }

  private writeMock(expenses: BusinessExpense[]): void {
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(expenses));
    } catch {
      // Modo privado o storage lleno: el modo simulado no persiste, el resto sigue.
    }
  }
}

const newestFirst = (a: BusinessExpense, b: BusinessExpense): number =>
  b.date.localeCompare(a.date) || +b.createdAt - +a.createdAt;
