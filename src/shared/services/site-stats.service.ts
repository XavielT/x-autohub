import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { unwrap } from '../../core/supabase/supabase-error';
import { CONTENT_PREFIXES, ContentKind, ContentViews, DayRange, EMPTY_STATS, SiteStats, parseContentViews, parseStats } from '../utils/site-stats';

/**
 * Las estadísticas de visitas del sitio (`/admin/estadisticas`). Solo un admin las lee: `site_stats()` (0078) comprueba el rol
 * y devuelve ya sumado, nunca las visitas una por una. En modo simulado no hay base: sale vacío.
 */
@Injectable({ providedIn: 'root' })
export class SiteStatsService {
  private readonly supabase = inject(SupabaseService);

  /** Visitas de cada publicación o artículo de un tipo: hoy, este mes y el total. Las más vistas primero. */
  contentViews(kind: ContentKind, limit = 50): Observable<ContentViews[]> {
    if (this.supabase.shouldUseMockData()) return of([]);
    return from(this.supabase.db.rpc('content_views', { p_prefixes: CONTENT_PREFIXES[kind], p_limit: limit })).pipe(map((res) => parseContentViews(unwrap(res))));
  }

  get(range: DayRange): Observable<SiteStats> {
    if (this.supabase.shouldUseMockData()) return of(EMPTY_STATS);
    return from(this.supabase.db.rpc('site_stats', { p_from: range.from, p_to: range.to })).pipe(map((res) => parseStats(unwrap(res))));
  }
}
