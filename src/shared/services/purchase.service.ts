import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of, switchMap, throwError } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { PurchaseRow } from '../../core/supabase/database.types';
import { translateDbError, unwrap } from '../../core/supabase/supabase-error';
import { PaymentMethod } from '../models/business-document.model';
import { ExpenseCategory } from '../models/business-expense.model';
import { Purchase, PurchaseDraft } from '../models/purchase.model';
import { filledItems, isPayable, isReceivable, purchaseTotal, stockUnits, validatePurchaseDraft } from '../utils/purchase-rules';
import { round2 } from '../utils/document-totals';
import { assertTouched } from './admin.service';
import { BusinessExpenseService } from './business-expense.service';
import { SupplierService } from './supplier.service';

/** Una sola cadena literal: ver `PRODUCT_COLUMNS` en `product.service.ts`. */
const PURCHASE_COLUMNS = 'id, supplier_id, purchase_date, reference, items, total, status, expense_id, stock_received_at, note, created_by, created_at, updated_at';

const MOCK_STORAGE_KEY = 'x-autohub.purchases';

export function toPurchase(row: PurchaseRow): Purchase {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    date: row.purchase_date,
    reference: row.reference,
    items: (row.items ?? []).map((i) => ({
      description: i.description,
      quantity: Number(i.quantity),
      unitCost: Number(i.unitCost),
      ...(i.partId ? { partId: Number(i.partId), variantId: i.variantId ? Number(i.variantId) : null } : {}),
    })),
    total: Number(row.total),
    status: row.status,
    expenseId: row.expense_id,
    stockReceivedAt: row.stock_received_at ? new Date(row.stock_received_at) : null,
    note: row.note,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

/**
 * Las compras a proveedores (`/admin/compras`). Solo un admin las lee y escribe (RLS, 0073). El total lo calcula la base y
 * pagar pasa por `pay_purchase()`, que crea el gasto de Finanzas y lo ata a la compra. Recibir pasa por `receive_purchase()`
 * (0074), que suma al stock las líneas enlazadas a un producto. En modo simulado viven en `localStorage`, el pago crea el gasto
 * por `BusinessExpenseService` y recibir solo marca la compra (el catálogo simulado no se toca).
 */
@Injectable({ providedIn: 'root' })
export class PurchaseService {
  private readonly supabase = inject(SupabaseService);
  private readonly expenses = inject(BusinessExpenseService);
  private readonly suppliers = inject(SupplierService);

  /** De la más reciente a la más vieja. */
  list(): Observable<Purchase[]> {
    if (this.supabase.shouldUseMockData()) return of(this.readMock().sort(newestFirst));

    return from(
      this.supabase.db.from('purchases').select(PURCHASE_COLUMNS).order('purchase_date', { ascending: false }).order('created_at', { ascending: false }),
    ).pipe(map((res) => unwrap(res).map(toPurchase)));
  }

  save(draft: PurchaseDraft): Observable<Purchase> {
    const invalid = validatePurchaseDraft(draft);
    if (invalid) return throwError(() => new Error(invalid));

    const items = filledItems(draft.items).map((i) => ({
      description: i.description.trim(),
      quantity: i.quantity,
      unitCost: round2(i.unitCost),
      ...(i.partId ? { partId: i.partId, variantId: i.variantId ?? null } : {}),
    }));
    const fields = {
      supplier_id: draft.supplierId,
      purchase_date: draft.date,
      reference: draft.reference.trim(),
      items,
      status: draft.status,
      note: draft.note.trim(),
    };

    if (this.supabase.shouldUseMockData()) {
      const all = this.readMock();
      const previous = all.find((p) => p.id === draft.id);
      if (previous?.expenseId && (JSON.stringify(previous.items) !== JSON.stringify(items) || previous.supplierId !== draft.supplierId)) {
        return throwError(() => new Error('Una compra pagada ya no cambia de proveedor ni de líneas: el gasto salió con ese monto.'));
      }
      if (previous?.expenseId && draft.status === 'cancelada') {
        return throwError(() => new Error('Una compra pagada no se puede cancelar: borra primero su gasto en Finanzas.'));
      }
      if (previous?.stockReceivedAt) {
        if (JSON.stringify(previous.items) !== JSON.stringify(items) || previous.supplierId !== draft.supplierId) {
          return throwError(() => new Error('Una compra recibida ya sumó al stock: no cambia de proveedor ni de líneas.'));
        }
        if (draft.status !== 'recibida') {
          return throwError(() => new Error('Una compra recibida ya sumó al stock: no vuelve atrás. Corrige el stock en el producto.'));
        }
      } else if (stockUnits(items) > 0 && draft.status === 'recibida' && previous?.status !== 'recibida') {
        return throwError(() => new Error('Para recibir una compra con productos usa «Recibir»: así suma al stock.'));
      }
      const now = new Date();
      const saved: Purchase = {
        id: previous?.id ?? `mock-p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        supplierId: fields.supplier_id,
        date: fields.purchase_date,
        reference: fields.reference,
        items,
        total: purchaseTotal(items),
        status: fields.status,
        expenseId: previous?.expenseId ?? null,
        stockReceivedAt: previous?.stockReceivedAt ?? null,
        note: fields.note,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      };
      this.writeMock(previous ? all.map((p) => (p.id === saved.id ? saved : p)) : [...all, saved]);
      return of(saved);
    }

    const request =
      draft.id === null
        ? this.supabase.db.from('purchases').insert(fields).select(PURCHASE_COLUMNS).single()
        : this.supabase.db.from('purchases').update(fields).eq('id', draft.id).select(PURCHASE_COLUMNS).single();

    return from(request).pipe(
      map((res) => {
        if (res.error) throw new Error(translateDbError(res.error));
        return toPurchase(res.data);
      }),
    );
  }

  /** Paga la compra: crea su gasto en Finanzas y la ata a él. Devuelve la compra ya pagada. */
  pay(purchase: Purchase, method: PaymentMethod, date: string, category: ExpenseCategory = 'repuestos'): Observable<Purchase> {
    if (!isPayable(purchase)) {
      return throwError(() => new Error(purchase.expenseId ? 'Esa compra ya está pagada.' : purchase.status === 'cancelada' ? 'Una compra cancelada no se paga.' : 'La compra no tiene monto que pagar.'));
    }

    if (this.supabase.shouldUseMockData()) {
      return this.suppliers.list().pipe(
        switchMap((list) =>
          this.expenses.save({
            id: null,
            date,
            amount: purchase.total,
            category,
            vendor: list.find((s) => s.id === purchase.supplierId)?.name ?? '',
            method,
            note: purchase.reference.trim() ? `Compra ${purchase.reference.trim()}` : 'Compra a proveedor',
          }),
        ),
        map((expense) => {
          const paid: Purchase = { ...purchase, expenseId: expense.id, updatedAt: new Date() };
          this.writeMock(this.readMock().map((p) => (p.id === paid.id ? paid : p)));
          return paid;
        }),
      );
    }

    return from(this.supabase.db.rpc('pay_purchase', { p_id: purchase.id, p_method: method, p_date: date, p_category: category })).pipe(
      map((res) => {
        if (res.error) throw new Error(translateDbError(res.error));
        return { ...purchase, expenseId: res.data as string, updatedAt: new Date() };
      }),
    );
  }

  /**
   * Recibe la compra: pasa a `recibida` y suma al stock de la tienda las líneas enlazadas a un producto, todo o nada
   * (`receive_purchase()`, 0074). Devuelve la compra y las unidades que subieron al stock.
   */
  receive(purchase: Purchase): Observable<{ purchase: Purchase; added: number }> {
    if (!isReceivable(purchase)) {
      return throwError(() => new Error(purchase.stockReceivedAt ? 'Esa compra ya se recibió y ya sumó al stock.' : 'Solo una compra pedida se puede recibir.'));
    }

    if (this.supabase.shouldUseMockData()) {
      const added = stockUnits(purchase.items);
      const received: Purchase = { ...purchase, status: 'recibida', stockReceivedAt: added > 0 ? new Date() : null, updatedAt: new Date() };
      this.writeMock(this.readMock().map((p) => (p.id === received.id ? received : p)));
      return of({ purchase: received, added });
    }

    return from(this.supabase.db.rpc('receive_purchase', { p_id: purchase.id })).pipe(
      map((res) => {
        if (res.error) throw new Error(translateDbError(res.error));
        const added = Number(res.data);
        const received: Purchase = { ...purchase, status: 'recibida', stockReceivedAt: added > 0 ? new Date() : null, updatedAt: new Date() };
        return { purchase: received, added };
      }),
    );
  }

  /** Una compra sin pagar ni recibir se borra; una pagada o una que ya sumó al stock no. */
  delete(purchase: Purchase): Observable<void> {
    if (purchase.expenseId) return throwError(() => new Error('Una compra pagada no se borra: borra primero su gasto en Finanzas.'));
    if (purchase.stockReceivedAt) return throwError(() => new Error('Una compra recibida ya sumó al stock: no se borra.'));

    if (this.supabase.shouldUseMockData()) {
      this.writeMock(this.readMock().filter((p) => p.id !== purchase.id));
      return of(undefined);
    }

    return from(this.supabase.db.from('purchases').delete().eq('id', purchase.id).select('id')).pipe(map((res) => assertTouched(unwrap(res))));
  }

  private readMock(): Purchase[] {
    try {
      const raw = localStorage.getItem(MOCK_STORAGE_KEY);
      if (!raw) return [];
      return (JSON.parse(raw) as Purchase[]).map((p) => ({ ...p, expenseId: p.expenseId ?? null, stockReceivedAt: p.stockReceivedAt ? new Date(p.stockReceivedAt) : null, createdAt: new Date(p.createdAt), updatedAt: new Date(p.updatedAt) }));
    } catch {
      return [];
    }
  }

  private writeMock(purchases: Purchase[]): void {
    try {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(purchases));
    } catch {
      // Modo privado o storage lleno: el modo simulado no persiste, el resto sigue.
    }
  }
}

const newestFirst = (a: Purchase, b: Purchase): number => b.date.localeCompare(a.date) || +b.createdAt - +a.createdAt;
