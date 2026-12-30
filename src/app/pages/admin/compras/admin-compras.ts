import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { catchError, forkJoin, of } from 'rxjs';
import { ProductService } from '../../../../shared/services/product.service';
import { ProductModel, ProductVariantModel } from '../../../../shared/models/product.model';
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
import { StockMinimumService } from '../../../../shared/services/stock-minimum.service';
import { DEFAULT_RESTOCK_MINIMUM, MinimumRow, RestockItem, StockMinimum, minimumRows, restockList } from '../../../../shared/utils/restock';
import { stockValue } from '../../../../shared/utils/stock-value';
import { filledItems, isPayable, isReceivable, payableTotal, purchaseTotal, stockUnits } from '../../../../shared/utils/purchase-rules';

type Tab = 'compras' | 'reponer' | 'valor' | 'proveedores';

const MINIMUM_KEY = 'x-autohub.restockMinimum';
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
 * gasto en Finanzas (una sola vez). Recibirla suma al stock de la tienda las líneas que apuntan a un producto (0074). Solo admin.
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
  private readonly productsApi = inject(ProductService);
  private readonly minimumsApi = inject(StockMinimumService);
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
  /** Los productos de la tienda a los que se puede enlazar una línea, y las opciones de los que las tienen. */
  readonly products = signal<ProductModel[]>([]);
  readonly variants = signal<ProductVariantModel[]>([]);
  /** Los mínimos propios de cada pieza. Es un extra: si no cargan, todo se mide con el mínimo general. */
  readonly ownMinimums = signal<StockMinimum[]>([]);
  readonly minimumsOpen = signal(false);
  readonly minimumRows = computed(() => minimumRows(this.products(), this.variants(), this.ownMinimums()));
  readonly receivingId = signal<string | null>(null);
  /** El stock con el que una pieza entra a "Por reponer"; se recuerda en este navegador. */
  readonly minimum = signal(readMinimum());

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

  readonly restock = computed(() => restockList(this.products(), this.variants(), this.purchases(), this.minimum(), this.ownMinimums()));
  readonly stockWorth = computed(() => stockValue(this.products(), this.variants(), this.purchases()));

  /** El total de lo que se está escribiendo, tal como lo va a calcular la base. */
  readonly draftTotal = computed(() => purchaseTotal(filledItems(this.purchaseDraft()?.items ?? [])));

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(false);
    // El catálogo es un extra: sin él las compras se registran igual, solo que sin enlazar productos.
    const catalog$ = this.productsApi.getAll().pipe(catchError(() => of([] as ProductModel[])));
    this.minimumsApi
      .list()
      .pipe(catchError(() => of([] as StockMinimum[])))
      .subscribe((list) => this.ownMinimums.set(list));
    forkJoin([this.suppliersApi.list(), this.purchasesApi.list(), catalog$]).subscribe({
      next: ([suppliers, purchases, products]) => {
        this.suppliers.set(suppliers);
        this.purchases.set(purchases);
        this.products.set(products);
        this.isLoading.set(false);
        const withOptions = products.filter((p) => p.hasVariants).map((p) => p.id);
        this.productsApi
          .getVariantsFor(withOptions)
          .pipe(catchError(() => of([] as ProductVariantModel[])))
          .subscribe((variants) => this.variants.set(variants));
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

  canReceive(purchase: Purchase): boolean {
    return isReceivable(purchase);
  }

  /** Las unidades que sumaría recibir esa compra al stock. */
  units(purchase: Purchase): number {
    return stockUnits(purchase.items);
  }

  hasOptions(partId: number | null | undefined): boolean {
    return !!partId && !!this.products().find((p) => p.id === partId)?.hasVariants;
  }

  optionsOf(partId: number | null | undefined): ProductVariantModel[] {
    return partId ? this.variants().filter((v) => v.productId === partId) : [];
  }

  /** "Recibida" solo se elige a mano si no hay productos enlazados: con ellos se usa «Recibir», que suma al stock. */
  readonly statusOptions = computed(() => {
    const d = this.purchaseDraft();
    if (!d) return this.statuses;
    const linked = stockUnits(d.items) > 0;
    const wasReceived = this.purchases().find((p) => p.id === d.id)?.status === 'recibida';
    return linked && !wasReceived ? this.statuses.filter((s) => s !== 'recibida') : this.statuses;
  });

  // --- Por reponer ---

  setMinimum(event: Event): void {
    const value = Math.max(0, Math.min(999, Math.floor(Number((event.target as HTMLInputElement).value) || 0)));
    this.minimum.set(value);
    try {
      localStorage.setItem(MINIMUM_KEY, String(value));
    } catch {
      // Sin storage el valor vale solo para esta visita.
    }
  }

  /** Fija (o quita, si se deja vacío) el mínimo propio de una pieza. El cambio se ve al instante y se deshace si la base lo rechaza. */
  setOwnMinimum(row: MinimumRow, event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim();
    const wanted = raw === '' ? null : Math.floor(Number(raw));
    if (wanted !== null && (!Number.isFinite(wanted) || wanted < 0 || wanted > 999)) {
      this.toast.show('El mínimo es un número entero de 0 a 999.', 'error');
      (event.target as HTMLInputElement).value = row.own === null ? '' : String(row.own);
      return;
    }
    const before = this.ownMinimums();
    const rest = before.filter((m) => !(m.partId === row.partId && m.variantId === row.variantId));
    this.ownMinimums.set(wanted === null ? rest : [...rest, { partId: row.partId, variantId: row.variantId, minimum: wanted }]);
    this.minimumsApi.set(row.partId, row.variantId, wanted).subscribe({
      error: (error: Error) => {
        this.ownMinimums.set(before);
        this.toast.show(error.message, 'error');
      },
    });
  }

  /** Arma una línea de compra con la pieza y la cantidad sugerida; si ya hay una compra abierta, la agrega ahí. */
  orderRestock(item: RestockItem): void {
    const line: PurchaseItem = { description: item.name, quantity: item.suggested, unitCost: item.lastCost ?? 0, partId: item.partId, variantId: item.variantId };
    const open = this.purchaseDraft();
    if (open) {
      const items = open.items.filter((i) => i.description.trim() !== '' || i.unitCost > 0);
      if (items.some((i) => i.partId === item.partId && (i.variantId ?? null) === item.variantId)) {
        this.toast.show('Esa pieza ya está en la compra que estás armando.', 'error');
      } else {
        this.purchaseDraft.set({ ...open, items: [...items, line] });
      }
    } else {
      const first = this.activeSuppliers()[0];
      if (!first) {
        this.toast.show('Primero agrega un proveedor en la pestaña Proveedores.', 'error');
        return;
      }
      this.purchaseDraft.set({ ...blankPurchase(first.id), items: [line] });
    }
    this.tab.set('compras');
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

  /** Enlaza la línea a un producto de la tienda (o la desenlaza). Si la línea no tiene descripción, toma el nombre del producto. */
  setItemProduct(index: number, event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    const product = raw ? this.products().find((p) => p.id === Number(raw)) : undefined;
    this.purchaseDraft.update((d) =>
      d
        ? {
            ...d,
            items: d.items.map((it, i) =>
              i === index
                ? { ...it, partId: product?.id ?? null, variantId: null, description: it.description.trim() === '' && product ? product.name : it.description }
                : it,
            ),
          }
        : d,
    );
  }

  setItemVariant(index: number, event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    this.purchaseDraft.update((d) => (d ? { ...d, items: d.items.map((it, i) => (i === index ? { ...it, variantId: raw ? Number(raw) : null } : it)) } : d));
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

  /** "Recibir" pide confirmar; confirmar suma al stock lo enlazado y marca la compra recibida. */
  startReceive(p: Purchase): void {
    this.receivingId.set(this.receivingId() === p.id ? null : p.id);
  }

  confirmReceive(p: Purchase): void {
    if (this.isSaving()) return;
    this.isSaving.set(true);
    this.purchasesApi.receive(p).subscribe({
      next: ({ purchase, added }) => {
        this.isSaving.set(false);
        this.receivingId.set(null);
        this.purchases.update((list) => list.map((x) => (x.id === purchase.id ? purchase : x)));
        this.toast.show(added > 0 ? `Compra recibida. Se sumaron ${added} ${added === 1 ? 'unidad' : 'unidades'} al stock.` : 'Compra recibida.');
        // El stock cambió: la lista de opciones y de productos del formulario se refresca la próxima vez que se abra.
        if (added > 0) this.refreshCatalog();
      },
      error: (error: Error) => {
        this.isSaving.set(false);
        this.toast.show(error.message, 'error');
      },
    });
  }

  private refreshCatalog(): void {
    this.productsApi
      .getAll()
      .pipe(catchError(() => of([] as ProductModel[])))
      .subscribe((products) => this.products.set(products));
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

function readMinimum(): number {
  try {
    const n = Number(localStorage.getItem(MINIMUM_KEY));
    return Number.isFinite(n) && localStorage.getItem(MINIMUM_KEY) !== null && n >= 0 ? Math.floor(n) : DEFAULT_RESTOCK_MINIMUM;
  } catch {
    return DEFAULT_RESTOCK_MINIMUM;
  }
}
