import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { catchError, forkJoin, of } from 'rxjs';
import { AdminService } from '../../../../shared/services/admin.service';
import { SiteStatsService } from '../../../../shared/services/site-stats.service';
import { Skeleton } from '../../../../shared/ui/skeleton/skeleton';
import { AdminOrderModel } from '../../../../shared/models/admin-order.model';
import { todayIso } from '../../../../shared/utils/document-totals';
import { inRange, percentChange } from '../../../../shared/utils/finance-summary';
import { isSale, saleDate } from '../../../../shared/utils/sales-report';
import {
  CONTENT_KINDS,
  CONTENT_KIND_LABELS,
  ContentKind,
  ContentViews,
  DEVICE_LABELS,
  EMPTY_STATS,
  STATS_PERIODS,
  STATS_PERIOD_LABELS,
  SiteStats,
  StatsPeriod,
  fillDays,
  pageLabel,
  previousStatsRange,
  referrerLabel,
  statsRange,
  viewsPerVisitor,
} from '../../../../shared/utils/site-stats';

/**
 * Estadísticas del sitio (`/admin/estadisticas`): cuánta gente lo visita, qué mira, de dónde llega y desde qué aparato. Solo lee:
 * la base ya devuelve todo sumado (`site_stats()`), nunca las visitas una por una. Las visitas se cuentan sin cookies ni IP y sin
 * contar al equipo (ver `AnalyticsService`). La conversión cruza los visitantes con los pedidos pagados del mismo período.
 */
@Component({
  selector: 'app-admin-estadisticas',
  imports: [DecimalPipe, Skeleton],
  templateUrl: './admin-estadisticas.html',
  styleUrl: './admin-estadisticas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminEstadisticas implements OnInit {
  private readonly statsApi = inject(SiteStatsService);
  private readonly admin = inject(AdminService);

  readonly periods = STATS_PERIODS;
  readonly periodLabels = STATS_PERIOD_LABELS;
  readonly deviceLabels: Record<string, string | undefined> = DEVICE_LABELS;
  readonly referrerLabel = referrerLabel;
  readonly pageLabel = pageLabel;
  readonly contentKinds = CONTENT_KINDS;
  readonly contentKindLabels = CONTENT_KIND_LABELS;

  /** Visitas por publicación o artículo del tipo elegido (no depende del período: hoy, mes y total). */
  readonly contentKind = signal<ContentKind>('productos');
  readonly content = signal<ContentViews[]>([]);
  readonly contentState = signal<'loading' | 'idle' | 'error'>('loading');
  readonly today = todayIso();

  readonly period = signal<StatsPeriod>('30');
  readonly isLoading = signal(true);
  readonly loadError = signal(false);
  readonly stats = signal<SiteStats>(EMPTY_STATS);
  readonly previous = signal<SiteStats>(EMPTY_STATS);
  private readonly orders = signal<AdminOrderModel[]>([]);

  readonly range = computed(() => statsRange(this.period(), this.today));
  readonly days = computed(() => fillDays(this.stats().daily, this.range()));
  readonly peakViews = computed(() => Math.max(1, ...this.days().map((d) => d.views)));
  readonly perVisitor = computed(() => viewsPerVisitor(this.stats()));

  /** Cuánto subió o bajó el total de visitas frente al período anterior de la misma duración (`null` si no hay con qué comparar). */
  readonly viewsChange = computed(() => percentChange(this.stats().views, this.previous().views));
  readonly visitorsChange = computed(() => percentChange(this.stats().visitors, this.previous().visitors));

  /** Pedidos pagados del período y qué parte de los visitantes compró (una aproximación: un cliente puede volver). */
  readonly sales = computed(() => this.orders().filter((o) => isSale(o) && inRange(saleDate(o), this.range())).length);
  readonly conversion = computed(() => (this.stats().visitors > 0 ? (this.sales() / this.stats().visitors) * 100 : null));

  readonly pages = computed(() => this.stats().pages.map((p) => ({ ...p, label: pageLabel(p.path) })));
  readonly maxPage = computed(() => Math.max(1, ...this.stats().pages.map((p) => p.views)));
  readonly maxReferrer = computed(() => Math.max(1, ...this.stats().referrers.map((r) => r.visitors)));
  readonly deviceTotal = computed(() => Math.max(1, this.stats().devices.reduce((s, d) => s + d.visitors, 0)));

  ngOnInit(): void {
    this.load();
    this.loadContent();
  }

  setContentKind(kind: ContentKind): void {
    if (kind === this.contentKind()) return;
    this.contentKind.set(kind);
    this.loadContent();
  }

  loadContent(): void {
    this.contentState.set('loading');
    this.statsApi.contentViews(this.contentKind()).subscribe({
      next: (list) => {
        this.content.set(list);
        this.contentState.set('idle');
      },
      error: () => this.contentState.set('error'),
    });
  }

  setPeriod(period: StatsPeriod): void {
    if (period === this.period()) return;
    this.period.set(period);
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(false);
    forkJoin({
      stats: this.statsApi.get(this.range()),
      previous: this.statsApi.get(previousStatsRange(this.period(), this.today)).pipe(catchError(() => of(EMPTY_STATS))),
      // Los pedidos son un extra: sin ellos solo falta la conversión.
      orders: this.admin.getOrders().pipe(catchError(() => of([] as AdminOrderModel[]))),
    }).subscribe({
      next: ({ stats, previous, orders }) => {
        this.stats.set(stats);
        this.previous.set(previous);
        this.orders.set(orders);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.loadError.set(true);
      },
    });
  }

  barHeight(views: number): number {
    return Math.round((views / this.peakViews()) * 100);
  }

  /** "+12 %", "−5 %" o `null` si no se puede comparar. */
  changeText(value: number | null): string | null {
    if (value === null) return null;
    const rounded = Math.round(value);
    return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)} % frente al período anterior`;
  }
}
