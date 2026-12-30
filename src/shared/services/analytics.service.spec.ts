import { deviceOf, trackablePath } from './analytics.service';

describe('AnalyticsService (helpers)', () => {
  it('solo cuenta la ruta, sin parámetros ni ancla, y nunca el panel', () => {
    expect(trackablePath('/tienda?q=frenos#a')).toBe('/tienda');
    expect(trackablePath('/')).toBe('/');
    expect(trackablePath('/admin/ventas')).toBeNull();
    expect(trackablePath('/admin')).toBeNull();
  });

  it('el aparato sale del ancho de la ventana', () => {
    expect(deviceOf(390)).toBe('movil');
    expect(deviceOf(768)).toBe('tablet');
    expect(deviceOf(1440)).toBe('escritorio');
  });
});
