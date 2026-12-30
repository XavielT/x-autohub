import { TestBed } from '@angular/core/testing';
import { AdminEstadisticas } from './admin-estadisticas';
import { SiteStatsService } from '../../../../shared/services/site-stats.service';
import { of } from 'rxjs';
import { SiteStats } from '../../../../shared/utils/site-stats';

const stats: SiteStats = {
  views: 120,
  visitors: 40,
  live: 3,
  daily: [{ day: new Date().toISOString().slice(0, 10), views: 120, visitors: 40 }],
  pages: [{ path: '/tienda/p/filtro-de-aire', views: 30, visitors: 20 }],
  referrers: [{ host: '', visitors: 25 }, { host: 'google.com', visitors: 15 }],
  devices: [{ device: 'movil', visitors: 30 }, { device: 'escritorio', visitors: 10 }],
};

describe('AdminEstadisticas', () => {
  it('sin visitas explica que se empiezan a contar desde esta versión', async () => {
    const fixture = TestBed.createComponent(AdminEstadisticas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Todavía no hay visitas');
  });

  it('muestra las cifras, lo más visto, el origen y el aparato', async () => {
    TestBed.overrideProvider(SiteStatsService, {
      useValue: { get: () => of(stats), contentViews: () => of([{ path: '/tienda/p/filtro-de-aire', today: 2, month: 11, total: 30, visitors: 20 }]) },
    });
    const fixture = TestBed.createComponent(AdminEstadisticas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('120');
    expect(text).toContain('Producto: filtro de aire');
    expect(text).toContain('Directo');
    expect(text).toContain('google.com');
    expect(text).toContain('Teléfono');
    expect(text).toContain('Visitas por publicación y artículo');
    expect(text).toContain('Hoy');
    expect(fixture.componentInstance.perVisitor()).toBe(3);
  });

  it('cambiar de período vuelve a pedir los datos', async () => {
    const fixture = TestBed.createComponent(AdminEstadisticas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.setPeriod('7');
    expect(fixture.componentInstance.period()).toBe('7');
    expect(fixture.componentInstance.range().from < fixture.componentInstance.range().to).toBe(true);
  });
});
