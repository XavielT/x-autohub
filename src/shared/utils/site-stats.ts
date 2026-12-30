import { addDaysIso } from './document-totals';

/** Lo que devuelve la base para un rango de días (`site_stats()`, migración 0078). */
export interface SiteStats {
  /** Páginas vistas. */
  views: number;
  /** Visitantes distintos (un navegador cuenta una vez, vuelva las veces que vuelva). */
  visitors: number;
  /** Visitantes de los últimos 5 minutos. */
  live: number;
  daily: { day: string; views: number; visitors: number }[];
  pages: { path: string; views: number; visitors: number }[];
  /** `host` vacío = entró directo (escribió el enlace, un marcador, WhatsApp…). */
  referrers: { host: string; visitors: number }[];
  devices: { device: string; visitors: number }[];
}

/** Las visitas de una publicación o artículo: hoy, en lo que va del mes y desde siempre (`content_views()`, 0078). */
export interface ContentViews {
  path: string;
  today: number;
  month: number;
  total: number;
  visitors: number;
}

export type ContentKind = 'productos' | 'autos' | 'hubmarket' | 'noticias';
export const CONTENT_KINDS: readonly ContentKind[] = ['productos', 'autos', 'hubmarket', 'noticias'];
export const CONTENT_KIND_LABELS: Record<ContentKind, string> = { productos: 'Productos', autos: 'Auto Hub', hubmarket: 'Hub Market', noticias: 'Noticias' };
/** Las rutas de ficha de cada tipo: lo que `content_views()` busca por prefijo. */
export const CONTENT_PREFIXES: Record<ContentKind, string[]> = {
  productos: ['/tienda/p/'],
  autos: ['/auto-hub-details/'],
  hubmarket: ['/car-details/', '/hub-market-part-details/', '/accessory-details/'],
  noticias: ['/news/'],
};

export function parseContentViews(raw: unknown): ContentViews[] {
  return Array.isArray(raw)
    ? raw.map((x) => {
        const r = (x ?? {}) as Record<string, unknown>;
        return { path: String(r['path'] ?? ''), today: num(r['today']), month: num(r['month']), total: num(r['total']), visitors: num(r['visitors']) };
      })
    : [];
}

export const EMPTY_STATS: SiteStats = { views: 0, visitors: 0, live: 0, daily: [], pages: [], referrers: [], devices: [] };

export type StatsPeriod = 'hoy' | '7' | '30' | '90';
export const STATS_PERIODS: readonly StatsPeriod[] = ['hoy', '7', '30', '90'];
export const STATS_PERIOD_LABELS: Record<StatsPeriod, string> = { hoy: 'Hoy', '7': '7 días', '30': '30 días', '90': '90 días' };

const DAYS: Record<StatsPeriod, number> = { hoy: 1, '7': 7, '30': 30, '90': 90 };

export interface DayRange {
  from: string;
  to: string;
}

/** El rango de un período, visto desde `today` (`YYYY-MM-DD`), extremos incluidos. */
export function statsRange(period: StatsPeriod, today: string): DayRange {
  return { from: addDaysIso(today, -(DAYS[period] - 1)), to: today };
}

/** El rango de la misma duración que termina el día antes de que empiece `range`: contra el que se compara. */
export function previousStatsRange(period: StatsPeriod, today: string): DayRange {
  const current = statsRange(period, today);
  return { from: addDaysIso(current.from, -DAYS[period]), to: addDaysIso(current.from, -1) };
}

/** Un día por cada fecha del rango, con ceros donde no hubo visitas (para que la gráfica no se salte días). */
export function fillDays(daily: SiteStats['daily'], range: DayRange): SiteStats['daily'] {
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const out: SiteStats['daily'] = [];
  for (let day = range.from; day <= range.to; day = addDaysIso(day, 1)) {
    out.push(byDay.get(day) ?? { day, views: 0, visitors: 0 });
  }
  return out;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const list = <T>(v: unknown, map: (x: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.map((x) => map((x ?? {}) as Record<string, unknown>)) : []);

/** Lo que llegó de la base, con cada campo en su sitio aunque falte alguno. */
export function parseStats(raw: unknown): SiteStats {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    views: num(r['views']),
    visitors: num(r['visitors']),
    live: num(r['live']),
    daily: list(r['daily'], (x) => ({ day: String(x['day'] ?? ''), views: num(x['views']), visitors: num(x['visitors']) })),
    pages: list(r['pages'], (x) => ({ path: String(x['path'] ?? ''), views: num(x['views']), visitors: num(x['visitors']) })),
    referrers: list(r['referrers'], (x) => ({ host: String(x['host'] ?? ''), visitors: num(x['visitors']) })),
    devices: list(r['devices'], (x) => ({ device: String(x['device'] ?? ''), visitors: num(x['visitors']) })),
  };
}

/** Páginas por visitante en el período (0 si no hubo visitas). */
export function viewsPerVisitor(stats: Pick<SiteStats, 'views' | 'visitors'>): number {
  return stats.visitors > 0 ? Math.round((stats.views / stats.visitors) * 10) / 10 : 0;
}

const FIXED_PAGES: Record<string, string> = {
  '/': 'Inicio',
  '/tienda': 'Tienda',
  '/servicios': 'Servicios del taller',
  '/agendar': 'Agendar una cita',
  '/auto-hub': 'Auto Hub',
  '/hub-market': 'Hub Market',
  '/social-hub': 'Comunidad',
  '/buscar': 'Búsqueda',
  '/checkout': 'Checkout',
  '/carrito': 'Carrito',
  '/novedades': 'Novedades',
  '/cuentas': 'Cuentas para pagar',
  '/login': 'Iniciar sesión',
  '/perfil': 'Perfil',
};

const humanize = (slug: string): string => decodeURIComponent(slug).replace(/-/g, ' ');

/** Un nombre legible para una ruta: "/tienda/p/filtro-de-aire" → "Producto: filtro de aire". */
export function pageLabel(path: string): string {
  if (FIXED_PAGES[path]) return FIXED_PAGES[path];
  let m = /^\/tienda\/p\/(.+)$/.exec(path);
  if (m) return `Producto: ${humanize(m[1])}`;
  m = /^\/tienda\/c\/(.+)$/.exec(path);
  if (m) return `Categoría: ${humanize(m[1])}`;
  m = /^\/servicios\/(.+)$/.exec(path);
  if (m) return `Servicio: ${humanize(m[1])}`;
  if (path.startsWith('/pedido/')) return 'Seguimiento de un pedido';
  m = /^\/auto-hub-details\/(.+)$/.exec(path);
  if (m) return `Vehículo de Auto Hub #${m[1]}`;
  m = /^\/car-details\/(.+)$/.exec(path);
  if (m) return `Vehículo de Hub Market #${m[1]}`;
  m = /^\/(?:hub-market-part-details|accessory-details)\/(.+)$/.exec(path);
  if (m) return `Publicación de Hub Market #${m[1]}`;
  m = /^\/news\/(.+)$/.exec(path);
  if (m) return `Noticia #${m[1]}`;
  return path;
}

export function referrerLabel(host: string): string {
  return host ? host.replace(/^www\./, '') : 'Directo (enlace escrito, WhatsApp, marcador…)';
}

export const DEVICE_LABELS: Record<string, string> = { movil: 'Teléfono', tablet: 'Tableta', escritorio: 'Computadora', desconocido: 'No se sabe' };
