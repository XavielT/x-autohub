import { CONTENT_PREFIXES, parseContentViews, EMPTY_STATS, fillDays, pageLabel, parseStats, previousStatsRange, referrerLabel, statsRange, viewsPerVisitor } from './site-stats';

describe('site-stats', () => {
  it('el rango de un período incluye hoy y cuenta hacia atrás', () => {
    expect(statsRange('hoy', '2026-12-30')).toEqual({ from: '2026-12-30', to: '2026-12-30' });
    expect(statsRange('7', '2026-12-30')).toEqual({ from: '2026-12-24', to: '2026-12-30' });
    expect(statsRange('30', '2026-12-30')).toEqual({ from: '2026-12-01', to: '2026-12-30' });
  });

  it('el período anterior dura lo mismo y termina el día antes', () => {
    expect(previousStatsRange('7', '2026-12-30')).toEqual({ from: '2026-12-17', to: '2026-12-23' });
    expect(previousStatsRange('hoy', '2026-12-30')).toEqual({ from: '2026-12-29', to: '2026-12-29' });
  });

  it('fillDays pone ceros en los días sin visitas', () => {
    const days = fillDays([{ day: '2026-12-02', views: 5, visitors: 3 }], { from: '2026-12-01', to: '2026-12-03' });
    expect(days).toEqual([
      { day: '2026-12-01', views: 0, visitors: 0 },
      { day: '2026-12-02', views: 5, visitors: 3 },
      { day: '2026-12-03', views: 0, visitors: 0 },
    ]);
  });

  it('parseStats tolera campos que faltan y números en texto', () => {
    expect(parseStats(null)).toEqual(EMPTY_STATS);
    const s = parseStats({ views: '12', visitors: 4, pages: [{ path: '/tienda', views: 7, visitors: 3 }], referrers: [{ host: '', visitors: 2 }] });
    expect(s.views).toBe(12);
    expect(s.pages[0]).toEqual({ path: '/tienda', views: 7, visitors: 3 });
    expect(s.referrers[0].host).toBe('');
    expect(s.devices).toEqual([]);
  });

  it('páginas por visitante, sin dividir entre cero', () => {
    expect(viewsPerVisitor({ views: 10, visitors: 4 })).toBe(2.5);
    expect(viewsPerVisitor({ views: 0, visitors: 0 })).toBe(0);
  });

  it('nombres legibles para las rutas', () => {
    expect(pageLabel('/')).toBe('Inicio');
    expect(pageLabel('/tienda/p/filtro-de-aire')).toBe('Producto: filtro de aire');
    expect(pageLabel('/tienda/c/frenos')).toBe('Categoría: frenos');
    expect(pageLabel('/pedido/abc')).toBe('Seguimiento de un pedido');
    expect(pageLabel('/otra-cosa')).toBe('/otra-cosa');
  });

  it('las visitas por ficha se leen aunque falten campos, y las rutas de ficha tienen nombre', () => {
    expect(parseContentViews(null)).toEqual([]);
    expect(parseContentViews([{ path: '/car-details/7', today: 1, month: '4', total: 9, visitors: 3 }])).toEqual([{ path: '/car-details/7', today: 1, month: 4, total: 9, visitors: 3 }]);
    expect(pageLabel('/car-details/7')).toBe('Vehículo de Hub Market #7');
    expect(pageLabel('/auto-hub-details/2')).toBe('Vehículo de Auto Hub #2');
    expect(pageLabel('/news/3')).toBe('Noticia #3');
    expect(CONTENT_PREFIXES.hubmarket).toContain('/accessory-details/');
  });

  it('el origen directo y el de un sitio', () => {
    expect(referrerLabel('')).toContain('Directo');
    expect(referrerLabel('www.google.com')).toBe('google.com');
  });
});
