import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { SupplierService } from '../../../../shared/services/supplier.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { PAYMENT_METHOD_LABELS, PaymentMethod } from '../../../../shared/models/business-document.model';
import {
  PURCHASE_STATUSES,
  PURCHASE_STATUS_LABELS,
  Purchase,
  PurchaseDraft,
  PurchaseItem,
  PurchaseStatus,
  Supplier,
  SupplierDraft,
} from '../../../../shared/models/purchase.model';
import { PAYMENT_METHODS } from '../../../../shared/utils/document-payments';
import { todayIso } from '../../../../shared/utils/document-totals';
import { filledItems, isPayable, payableTotal, purchaseTotal } from '../../../../shared/utils/purchase-rules';

type Tab = 'compras' | 'proveedores';
type Filter = 'todas' | 'porPagar' | 'pagadas';

const blankItem = (): PurchaseItem => ({ description: '', quantity: 1, unitCost: 0 });

const blankPurchase = (supplierId: string): PurchaseDraft => ({
  id: null,
  supplierId,
  date: todayIso(),
  reference: '',
  items: [blankItem()],
  status: 'pedida',
  note: '',
});

const blankSupplier = (): SupplierDraft => ({ id: null, name: '', phone: '', rnc: '', note: '', isActive: true });

/**
 * Compras y proveedores (`/admin/compras`): a quién se le compra, qué se pidió y qué falta por pagar. Pagar una compra crea su
 * gasto en Finanzas (una sola vez) y no toca el stock de la tienda. Solo admin.
 */
@Component({
  selector: 'app-admin-compras',
  imports: [DatePipe, DecimalPipe, Skeleton],
  templateUrl: './admin-compras.html',
  styleUrl: './admin-compras.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminCompras implements OnInit {
  private readonly purchasesApi = inject(PurchaseService);
  private readonly suppliersApi = inject(SupplierService);
  private readonly toast = inject(ToastService);

  readonly statuses = PURCHASE_STATUSES;
  readonly statusLabels = PURCHASE_STATUS_LABELS;
  readonly methods = PAYMENT_METHODS;
  readonly methodLabels = PAYMENT_METHOD_LABELS;
  readonly today = todayIso();

  readonly tab = signal<Tab>('compras');
  readonly filter = signal<Filter>('todas');
  readonly isLoading = signal(true);
  readonly loadError = signal(false);

  readonly suppliers = signal<Supplier[]>([]);
  readonly purchases = signal<Purchase[]>([]);

  readonly purchaseDraft = signal<PurchaseDraft | null>(null);
  readonly supplierDraft = signal<SupplierDraft | null>(null);
  readonly isSaving = signal(false);
  readonly payingId = signal<string | null>(null);
  readonly payMethod = signal<PaymentMethod>('transferencia');
  readonly confirmingDeleteId = signal<string | null>(null);

  readonly activeSuppliers = computed(() => this.suppliers().filter((s) => s.isActive));
  readonly payable = computed(() => payableTotal(this.purchases()));
  readonly payableCount = computed(() => this.purchases().filter((p) => p.expenseId === null && p.status !== 'cancelada').length);

  readonly visible = computed(() => {
    const f = this.filter();
    return this.purchases().filter((p) => (f === 'porPagar' ? p.expenseId === null && p.status !== 'cancelada' : f === 'pagadas' ? p.expenseId !== null : true));
  });

  /** El total de lo que se está escribiendo, tal como lo va a calcular la base. */
  readonly draftTotal = computed(() => purchaseTotal(filledItems(this.purchaseDraft()?.items ?? [])));

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(false);
    forkJoin([this.suppliersApi.list(), this.purchasesApi.list()]).subscribe({
      next: ([suppliers, purchases]) => {
        this.suppliers.set(suppliers);
        this.purchases.set(purchases);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.loadError.set(true);
      },
    });
  }

  supplierName(id: string): string {
    return this.suppliers().find((s) => s.id === id)?.name ?? 'Proveedor borrado';
  }

  purchaseCount(supplier: Supplier): number {
    return this.purchases().filter((p) => p.supplierId === supplier.id).length;
  }

  canPay(purchase: Purchase): boolean {
    return isPayable(purchase);
  }

  // --- Compras ---

  newPurchase(): void {
    const first = this.activeSuppliers()[0];
    if (!first) {
      this.toast.show('Primero agrega un proveedor en la pestaña Proveedores.', 'error');
      return;
    }
    this.purchaseDraft.set(blankPurchase(first.id));
  }

  editPurchase(p: Purchase): void {
    this.purchaseDraft.set({
      id: p.id,
      supplierId: p.supplierId,
      date: p.date,
      reference: p.reference,
      items: p.items.length ? p.items.map((i) => ({ ...i })) : [blankItem()],
      status: p.status,
      note: p.note,
    });
  }

  cancelPurchase(): void {
    this.purchaseDraft.set(null);
  }

  private patchPurchase(change: Partial<PurchaseDraft>): void {
    this.purchaseDraft.update((d) => (d ? { ...d, ...change } : d));
  }

  setPurchaseText(field: 'reference' | 'note' | 'date', event: Event): void {
    this.patchPurchase({ [field]: (event.target as HTMLInputElement).value });
  }

  setSupplier(event: Event): void {
    this.patchPurchase({ supplierId: (event.target as HTMLSelectElement).value });
  }

  setStatus(event: Event): void {
    this.patchPurchase({ status: (event.target as HTMLSelectElement).value as PurchaseStatus });
  }

  addItem(): void {
    this.purchaseDraft.update((d) => (d ? { ...d, items: [...d.items, blankItem()] } : d));
  }

  removeItem(index: number): void {
    this.purchaseDraft.update((d) => (d ? { ...d, items: d.items.length > 1 ? d.items.filter((_, i) => i !== index) : [blankItem()] } : d));
  }

  setItem(index: number, field: keyof PurchaseItem, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const value = field === 'description' ? raw : raw.trim() === '' ? 0 : Number(raw);
    this.purchaseDraft.update((d) => (d ? { ...d, items: d.items.map((it, i) => (i === index ? { ...it, [field]: value } : it)) } : d));
  }

  savePurchase(): void {
    const draft = this.purchaseDraft();
    if (!draft || this.isSaving()) return;

    this.isSaving.set(true);
    this.purchasesApi.save(draft).subscribe({
      next: (saved) => {
        this.isSaving.set(false);
        this.purchaseDraft.set(null);
        this.purchases.update((list) => [saved, ...list.filter((p) => p.id !== saved.id)].sort((a, b) => b.date.localeCompare(a.date)));
        this.toast.show('Compra guardada.');
      },
      error: (error: Error) => {
        this.isSaving.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  /** "Pagar" abre la elección del método; "Confirmar pago" crea el gasto en Finanzas. */
  startPay(p: Purchase): void {
    this.payingId.set(this.payingId() === p.id ? null : p.id);
  }

  setPayMethod(event: Event): void {
    this.payMethod.set((event.target as HTMLSelectElement).value as PaymentMethod);
  }

  confirmPay(p: Purchase): void {
    if (this.isSaving()) return;
    this.isSaving.set(true);
    this.purchasesApi.pay(p, this.payMethod(), this.today).subscribe({
      next: (paid) => {
        this.isSaving.set(false);
        this.payingId.set(null);
        this.purchases.update((list) => list.map((x) => (x.id === paid.id ? paid : x)));
        this.toast.show('Compra pagada. El gasto ya está en Finanzas.');
      },
      error: (error: Error) => {
        this.isSaving.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  removePurchase(p: Purchase): void {
    if (this.confirmingDeleteId() !== p.id) {
      this.confirmingDeleteId.set(p.id);
      return;
    }
    this.purchasesApi.delete(p).subscribe({
      next: () => {
        this.confirmingDeleteId.set(null);
        this.purchases.update((list) => list.filter((x) => x.id !== p.id));
        this.toast.show('Compra borrada.');
      },
      error: (error: Error) => {
        this.confirmingDeleteId.set(null);
        this.toast.show(error.message, 'error');
      },
    });
  }

  // --- Proveedores ---

  newSupplier(): void {
    this.supplierDraft.set(blankSupplier());
  }

  editSupplier(s: Supplier): void {
    this.supplierDraft.set({ id: s.id, name: s.name, phone: s.phone, rnc: s.rnc, note: s.note, isActive: s.isActive });
  }

  cancelSupplier(): void {
    this.supplierDraft.set(null);
  }

  setSupplierText(field: 'name' | 'phone' | 'rnc' | 'note', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.supplierDraft.update((d) => (d ? { ...d, [field]: value } : d));
  }

  setSupplierActive(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.supplierDraft.update((d) => (d ? { ...d, isActive: checked } : d));
  }

  saveSupplier(): void {
    const draft = this.supplierDraft();
    if (!draft || this.isSaving()) return;

    this.isSaving.set(true);
    this.suppliersApi.save(draft).subscribe({
      next: (saved) => {
        this.isSaving.set(false);
        this.supplierDraft.set(null);
        this.suppliers.update((list) => [...list.filter((s) => s.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'es')));
        this.toast.show('Proveedor guardado.');
      },
      error: (error: Error) => {
        this.isSaving.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  removeSupplier(s: Supplier): void {
    if (this.purchaseCount(s) > 0) {
      this.toast.show('Ese proveedor tiene compras: no se borra, apágalo desde Editar.', 'error');
      return;
    }
    if (this.confirmingDeleteId() !== s.id) {
      this.confirmingDeleteId.set(s.id);
      return;
    }
    this.suppliersApi.delete(s).subscribe({
      next: () => {
        this.confirmingDeleteId.set(null);
        this.suppliers.update((list) => list.filter((x) => x.id !== s.id));
        this.toast.show('Proveedor borrado.');
      },
      error: (error: Error) => {
        this.confirmingDeleteId.set(null);
        this.toast.show(error.message, 'error');
      },
    });
  }
}
