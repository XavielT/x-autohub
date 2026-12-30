import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AdminService } from '../../../../shared/services/admin.service';
import { SiteSettingsService } from '../../../../shared/services/site-settings.service';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { ProductService } from '../../../../shared/services/product.service';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { AdminOrderModel } from '../../../../shared/models/admin-order.model';
import { Purchase } from '../../../../shared/models/purchase.model';
import { ProductModel, ProductVariantModel } from '../../../../shared/models/product.model';
import { todayIso } from '../../../../shared/utils/document-totals';
import { PERIODS, PERIOD_LABELS, PeriodId, percentChange, periodRange, previousRange } from '../../../../shared/utils/finance-summary';
import { SLOW_STOCK_DAYS, slowStock } from '../../../../shared/utils/slow-stock';
import { stockValue } from '../../../../shared/utils/stock-value';
import { UnpaidOrder, awaitingPayment, lastCosts, marginEstimate, salesSummary, topProducts, unpaidOrders, unpaidReminderLink } from '../../../../shared/utils/sales-report';

/**
 * Ventas de la tienda en línea (`/admin/ventas`): lo vendido en un período, el ticket promedio, lo más vendido y un margen
 * estimado con el último costo de compra. Solo lee: una foto que se calcula al abrir. Una venta es un pedido con el pago ya
 * confirmado; lo que espera pago se muestra aparte. No mezcla las facturas del taller: eso es Finanzas.
 */
@Component({
  selector: 'app-admin-ventas',
  imports: [DatePipe, DecimalPipe, RouterLink, Skeleton],
  templateUrl: './admin-ventas.html',
  styleUrl: './admin-ventas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminVentas implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly purchasesApi = inject(PurchaseService);
  private readonly settings = inject(SiteSettingsService);
  private readonly productsApi = inject(ProductService);

  readonly periods = PERIODS;
  readonly periodLabels = PERIOD_LABELS;
  readonly today = todayIso();

  readonly period = signal<PeriodId>('mes');
  readonly isLoading = signal(true);
  readonly loadError = signal(false);
  readonly orders = signal<AdminOrderModel[]>([]);
  readonly purchases = signal<Purchase[]>([]);
  private readonly catalog = signal<ProductModel[]>([]);
  private readonly variants = signal<ProductVariantModel[]>([]);
  readonly slowDays = SLOW_STOCK_DAYS;
  private readonly businessName = signal('');

  readonly range = computed(() => periodRange(this.period(), this.today));
  readonly summary = computed(() => salesSummary(this.orders(), this.range()));
  readonly previous = computed(() => {
    const r = previousRange(this.period(), this.today);
    return r ? salesSummary(this.orders(), r) : null;
  });
  /** Cuánto cambió el ingreso contra el período anterior, o `null` si no hay base. */
  readonly change = computed(() => {
    const prev = this.previous();
    return prev ? percentChange(this.summary().revenue, prev.revenue) : null;
  });
  readonly waiting = computed(() => awaitingPayment(this.orders()));
  /** Los pedidos sin pagar, el más viejo primero. */
  readonly unpaid = computed(() => unpaidOrders(this.orders(), this.today));
  readonly products = computed(() => topProducts(this.orders(), this.range(), lastCosts(this.purchases()), 10));
  readonly margin = computed(() => marginEstimate(this.products()));
  /** Mercancía con existencias que no se ha vendido en ${SLOW_STOCK_DAYS} días (de hoy, sin importar el período). */
  readonly slow = computed(() => slowStock(stockValue(this.catalog(), this.variants(), this.purchases()).rows, this.orders(), this.today));
  readonly slowTotal = computed(() => this.slow().reduce((sum, r) => sum + r.tiedUp, 0));

  ngOnInit(): void {
    this.load();
    this.settings.getBusinessProfile().subscribe({ next: (p) => this.businessName.set(p.legalName), error: () => undefined });
  }

  /** El enlace de WhatsApp con el recordatorio de pago; vacío si el pedido no trae teléfono. */
  reminderLink(row: UnpaidOrder): string {
    const origin = typeof location === 'undefined' ? '' : location.origin;
    return unpaidReminderLink(row.order, this.businessName() || 'X AutoHub', origin ? `${origin}/pedido/${row.order.id}` : '');
  }

  /** El catálogo es un extra: sin él Ventas se ve igual, solo que sin la mercancía parada. */
  private loadCatalog(): void {
    this.productsApi
      .getAll()
      .pipe(catchError(() => of([] as ProductModel[])))
      .subscribe((products) => {
        this.catalog.set(products);
        this.productsApi
          .getVariantsFor(products.filter((p) => p.hasVariants).map((p) => p.id))
          .pipe(catchError(() => of([] as ProductVariantModel[])))
          .subscribe((variants) => this.variants.set(variants));
      });
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(false);
    // Las compras son un extra: sin ellas se ven las ventas, solo que sin margen.
    const purchases$ = this.purchasesApi.list().pipe(catchError(() => of([] as Purchase[])));
    forkJoin([this.admin.getOrders(), purchases$]).subscribe({
      next: ([orders, purchases]) => {
        this.orders.set(orders);
        this.purchases.set(purchases);
        this.isLoading.set(false);
        this.loadCatalog();
      },
      error: () => {
        this.isLoading.set(false);
        this.loadError.set(true);
      },
    });
  }
}
