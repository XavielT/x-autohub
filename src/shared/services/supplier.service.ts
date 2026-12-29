import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of, throwError } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { SupplierRow } from '../../core/supabase/database.types';
import { translateDbError, unwrap } from '../../core/supabase/supabase-error';
import { Supplier, SupplierDraft } from '../models/purchase.model';
import { validateSupplierDraft } from '../utils/purchase-rules';
import { assertTouched } from './admin.service';

/** Una sola cadena literal: ver `PRODUCT_COLUMNS` en `product.service.ts`. */
const SUPPLIER_COLUMNS = 'id, name, phone, rnc, note, is_active, created_by, created_at, updated_at';

const MOCK_STORAGE_KEY = 'x-autohub.suppliers';

export function toSupplier(row: SupplierRow): Supplier {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    rnc: row.rnc,
    note: row.note,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

/**
 * El directorio de proveedores (`/admin/compras`). Solo un admin lo lee y escribe (RLS, 0073). Un proveedor con compras no se
 * borra (la base lo impide): se apaga. En modo simulado vive en `localStorage`.
 */
@Injectable({ providedIn: 'root' })
export class SupplierService {
  private readonly supabase = inject(SupabaseService);

  /** Por nombre. */
  list(): Observable<Supplier[]> {
    if (this.supabase.shouldUseMockData()) return of(this.readMock().sort(byName));

    return from(this.supabase.db.from('suppliers').select(SUPPLIER_COLUMNS).order('name')).pipe(map((res) => unwrap(res).map(toSupplier)));
  }

  save(draft: SupplierDraft): Observable<Supplier> {
    const invalid = validateSupplierDraft(draft);
    if (invalid) return throwError(() => new Error(invalid));

    const fields = { name: draft.name.trim(), phone: draft.phone.trim(), rnc: draft.rnc.trim(), note: draft.note.trim(), is_active: draft.isActive };

    if (this.supabase.shouldUseMockData()) {
      const all = this.readMock();
      const previous = all.find((s) => s.id === draft.id);
      const now = new Date();
      const saved: Supplier = {
        id: previous?.id ?? `mock-s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        name: fields.name,
        phone: fields.phone,
        rnc: fields.rnc,
        note: fields.note,
        isActive: fields.is_active,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      };
      this.writeMock(previous ? all.map((s) => (s.id === saved.id ? saved : s)) : [...all, saved]);
      return of(saved);
    }

    const request =
      draft.id === null
        ? this.supabase.db.from('suppliers').insert(fields).select(SUPPLIER_COLUMNS).single()
        : this.supabase.db.from('suppliers').update(fields).eq('id', draft.id).select(SUPPLIER_COLUMNS).single();

    return from(request).pipe(
      map((res) => {
        if (res.error) throw new Error(translateDbError(res.error));
        return toSupplier(res.data);
      }),
    );
  }

  delete(supplier: Supplier): Observable<void> {
    if (this.supabase.shouldUseMockData()) {
      this.writeMock(this.readMock().filter((s) => s.id !== supplier.id));
      return of(undefined);
    }

    return from(this.supabase.db.from('suppliers').delete().eq('id', supplier.id).select('id')).pipe(
      map((res) => assertTouched(unwrap(res))),
    );
  }

  private readMock(): Supplier[] {
    try {
      const raw = localStorage.getItem(MOCK_STORAGE_KEY);
      if (!raw) return [];
      return (JSON.parse(raw) as Supplier[]).map((s) => ({ ...s, createdAt: new Date(s.createdAt), updatedAt: new Date(s.updatedAt) }));
    } catch {
      return [];
    }
  }

  private writeMock(suppliers: Supplier[]): void {
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(suppliers));
    } catch {
      // Modo privado o storage lleno: el modo simulado no persiste, el resto sigue.
    }
  }
}

const byName = (a: Supplier, b: Supplier): number => a.name.localeCompare(b.name, 'es');
