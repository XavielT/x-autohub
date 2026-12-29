import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';

import { Perfil } from './perfil';
import { AuthService } from '../../../shared/services/auth.service';
import { HubMarketService } from '../../../shared/services/hub-market.service';
import { OrderService } from '../../../shared/services/order.service';
import { UserModel } from '../../../shared/models/user.model';
import { HubMarketItemModel } from '../../../shared/models/hub-market-item.model';
import { UserOrderModel } from '../../../shared/models/user-order.model';

const USUARIO: UserModel = {
  id: 'u-1',
  displayName: 'Xaviel Terrero',
  email: 'xaviel@correo.com',
  phone: '809-555-0101',
  location: 'Santiago',
  isVerified: true,
  role: 'user',
  isAdmin: false,
  createdAt: '2026-07-06T10:00:00Z',
};

const PUBLICACION: HubMarketItemModel = {
  id: 1,
  title: 'Honda Civic 2018',
  description: 'Un dueno',
  images: ['assets/imgs/x.jpg'],
  price: 1250000,
  location: 'Santiago',
  sellerName: 'Xaviel Terrero',
  sellerId: 'u-1',
  category: 'vehiculos',
  isFeatured: false,
  detailRoute: '/car-details/1',
  vehicleSpecs: { year: 2018, mileage: 68000 },
};

const PEDIDO: UserOrderModel = {
  id: '7f038d63-ac9d-41d2-af3d-1c8cae1f62b6',
  orderNumber: 1042,
  createdAt: new Date('2026-08-12T11:05:00Z'),
  itemCount: 3,
  total: 28750,
  status: 'paid',
  fulfillment: 'shipping',
  paymentMethodId: 'transfer',
  hasProof: true,
  wantsInstallation: false,
};

describe('Perfil', () => {
  function montar(options: {
    user?: UserModel | null;
    publicaciones?: HubMarketItemModel[];
    pedidos?: UserOrderModel[];
  } = {}) {
    const user = signal<UserModel | null>(options.user ?? USUARIO);
    const updateProfile = vi.fn((changes: { displayName: string; phone?: string; location?: string }) => {
      const next = { ...user()!, ...changes };
      user.set(next);
      return of(next);
    });

    const markSold = vi.fn(() => of({ soldAt: '2026-10-25T12:00:00Z', expiresAt: '2026-12-01T00:00:00Z' }));
    const renew = vi.fn(() => of({ soldAt: undefined, expiresAt: new Date(Date.now() + 40 * 86_400_000).toISOString() }));

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user, updateProfile } },
        {
          provide: HubMarketService,
          useValue: { getBySellerId: vi.fn(() => of(options.publicaciones ?? [PUBLICACION])), markSold, renew },
        },
        {
          provide: OrderService,
          useValue: { getMyOrders: vi.fn(() => of(options.pedidos ?? [PEDIDO])) },
        },
      ],
    });

    const fixture = TestBed.createComponent(Perfil);
    return { fixture, componente: fixture.componentInstance, user, updateProfile, markSold, renew };
  }

  // --- Vendida y vencida (0030) -----------------------------------------------

  describe('ciclo de vida de una publicación', () => {
    const enDias = (dias: number) => new Date(Date.now() + dias * 24 * 60 * 60 * 1000 + 60_000).toISOString();
    const botones = (fixture: { nativeElement: unknown }) =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.perfil__life-btn')).map((b) => b.textContent?.trim());

    it('a la venta y con plazo de sobra: dice cuando vence y solo ofrece marcarla vendida', async () => {
      const { fixture } = montar({ publicaciones: [{ ...PUBLICACION, status: 'aprobado', expiresAt: enDias(40) }] });
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Vence en 40 días');
      expect(botones(fixture)).toEqual(['Marcar como vendida']);
    });

    it('a una semana de vencer ofrece también renovar', async () => {
      const { fixture } = montar({ publicaciones: [{ ...PUBLICACION, status: 'aprobado', expiresAt: enDias(3) }] });
      await fixture.whenStable();

      expect(botones(fixture)).toEqual(['Marcar como vendida', 'Renovar']);
    });

    it('vencida: no se puede vender, se renueva', async () => {
      const { fixture } = montar({ publicaciones: [{ ...PUBLICACION, status: 'aprobado', expiresAt: enDias(-2) }] });
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Vencida');
      expect(botones(fixture)).toEqual(['Renovar']);
    });

    it('vendida: dice Vendida y deja volver a publicarla', async () => {
      const { fixture } = montar({
        publicaciones: [{ ...PUBLICACION, status: 'aprobado', soldAt: '2026-10-01T00:00:00Z', expiresAt: enDias(40) }],
      });
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Vendida');
      expect(botones(fixture)).toEqual(['Volver a publicar']);
    });

    it('una publicación pendiente no muestra nada de esto', async () => {
      const { fixture } = montar({ publicaciones: [{ ...PUBLICACION, status: 'pendiente', expiresAt: enDias(40) }] });
      await fixture.whenStable();

      expect(botones(fixture)).toEqual([]);
    });

    it('lo sembrado, sin plazo, tampoco', async () => {
      const { fixture } = montar({ publicaciones: [{ ...PUBLICACION, status: undefined }] });
      await fixture.whenStable();

      expect(botones(fixture)).toEqual([]);
    });

    it('marcarla vendida llama al servicio y actualiza la tarjeta sin recargar', async () => {
      const { fixture, markSold } = montar({ publicaciones: [{ ...PUBLICACION, status: 'aprobado', expiresAt: enDias(40) }] });
      await fixture.whenStable();

      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.perfil__life-btn')!.click();
      await fixture.whenStable();

      expect(markSold).toHaveBeenCalledWith(PUBLICACION.id);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Vendida');
      expect(botones(fixture)).toEqual(['Volver a publicar']);
    });

    it('renovar llama al servicio y la deja a la venta', async () => {
      const { fixture, renew } = montar({
        publicaciones: [{ ...PUBLICACION, status: 'aprobado', soldAt: '2026-10-01T00:00:00Z', expiresAt: enDias(40) }],
      });
      await fixture.whenStable();

      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.perfil__life-btn')!.click();
      await fixture.whenStable();

      expect(renew).toHaveBeenCalledWith(PUBLICACION.id);
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Vendida');
      expect(botones(fixture)).toEqual(['Marcar como vendida']);
    });
  });

  it('los atajos llevan a cada sección y Pedidos va primero', async () => {
    const { fixture } = montar();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('.perfil__jump-chip')).toHaveLength(5);
    for (const id of ['pedidos', 'citas', 'garaje', 'favoritos', 'publicaciones']) {
      expect(el.querySelector('#' + id)).not.toBeNull();
    }
    const ids = [...el.querySelectorAll('.perfil__section')].map((s) => s.id);
    expect(ids.indexOf('pedidos')).toBeLessThan(ids.indexOf('citas'));
  });

  it('muestra los datos del usuario en sesión', async () => {
    const { fixture } = montar();
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Xaviel Terrero');
    expect(texto).toContain('xaviel@correo.com');
    expect(texto).toContain('809-555-0101');
    expect(texto).toContain('Santiago');
    expect(texto).toContain('Verificado');
  });

  it('dice "Sin teléfono" cuando no hay, en vez de dejarlo en blanco', async () => {
    const { fixture } = montar({ user: { ...USUARIO, phone: undefined } });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin teléfono');
  });

  // Dos pruebas y no una: `TestBed` no se puede reconfigurar despues de crear un
  // componente, asi que cada montaje necesita su propio caso.
  it('no muestra rol a un usuario normal', async () => {
    const { fixture } = montar();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Administrador');
  });

  it('muestra el rol de forma discreta a un admin', async () => {
    const { fixture } = montar({ user: { ...USUARIO, role: 'admin', isAdmin: true } });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Administrador');
  });

  it('distingue al moderador del admin', async () => {
    const { fixture } = montar({ user: { ...USUARIO, role: 'moderador' } });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Moderador');
    expect(texto).not.toContain('Administrador');
  });

  it('lista las publicaciones del usuario', async () => {
    const { fixture, componente } = montar();
    await fixture.whenStable();

    expect(componente.publications().length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Honda Civic 2018');
  });

  // --- Estado de moderacion (fase 5) ----------------------------------------

  it('marca "Pendiente" lo que todavía no se ha revisado', async () => {
    const { fixture } = montar({
      publicaciones: [{ ...PUBLICACION, status: 'pendiente' }],
    });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Pendiente');
  });

  it('muestra el motivo debajo de lo rechazado: es lo que dice que corregir', async () => {
    const { fixture } = montar({
      publicaciones: [
        {
          ...PUBLICACION,
          status: 'rechazado',
          rejectionReason: 'Las fotos no dejan ver el vehículo completo.',
        },
      ],
    });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Rechazado');
    expect(texto).toContain('Las fotos no dejan ver el vehículo completo.');
  });

  it('lo sembrado, sin status, se lee como aprobado y no como pendiente', async () => {
    const { fixture, componente } = montar({
      publicaciones: [{ ...PUBLICACION, status: undefined }],
    });
    await fixture.whenStable();

    expect(componente.statusOf({ ...PUBLICACION, status: undefined })).toBe('aprobado');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Pendiente');
  });

  it('ofrece publicar cuando no hay publicaciones', async () => {
    const { fixture } = montar({ publicaciones: [] });
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('Todavía no has publicado nada');
    expect(texto).toContain('Publicar mi primer artículo');
  });

  it('lista la actividad con su estado en español', async () => {
    const { fixture } = montar();
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(texto).toContain('3 artículos');
    expect(texto).toContain('28,750');
    expect(texto).toContain('Pagado');
    // El número que se le dice al cliente, no el uuid.
    expect(texto).toContain('#1042');
    expect(texto).not.toContain('7f038d63');
  });

  describe('Mis pedidos', () => {
    it('cada pedido lleva a su página', async () => {
      const { fixture } = montar();
      await fixture.whenStable();

      const link = (fixture.nativeElement as HTMLElement).querySelector('.perfil__order-main');
      expect(link?.getAttribute('href')).toBe('/pedido/7f038d63-ac9d-41d2-af3d-1c8cae1f62b6');
    });

    it('resalta el que espera el comprobante, y solo ese', async () => {
      const { fixture } = montar({
        pedidos: [
          { ...PEDIDO, id: 'a', status: 'awaiting_payment', hasProof: false },
          { ...PEDIDO, id: 'b', orderNumber: 1043, status: 'awaiting_payment', hasProof: true },
          { ...PEDIDO, id: 'c', orderNumber: 1044, status: 'awaiting_payment', hasProof: false, paymentMethodId: 'whatsapp' },
        ],
      });
      await fixture.whenStable();
      const el = fixture.nativeElement as HTMLElement;

      expect(el.querySelectorAll('.perfil__order--attention').length).toBe(1);
      expect(el.querySelector('.perfil__order-action')?.textContent).toContain('Sube tu comprobante');
    });

    it('la sección se puede enlazar con #pedidos', async () => {
      const { fixture } = montar();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('#pedidos')).not.toBeNull();
    });
  });

  it('avisa de que las compras sin cuenta no aparecen', async () => {
    const { fixture } = montar();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'sin cuenta no aparecen aquí',
    );
  });

  it('un artículo en singular no dice "artículos"', async () => {
    const { fixture } = montar({ pedidos: [{ ...PEDIDO, itemCount: 1 }] });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1 artículo');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('1 artículos');
  });

  describe('edicion', () => {
    it('precarga el formulario con los datos actuales', async () => {
      const { fixture, componente } = montar();
      await fixture.whenStable();

      componente.startEdit();

      expect(componente.form.getRawValue()).toEqual({
        displayName: 'Xaviel Terrero',
        phone: '809-555-0101',
        location: 'Santiago',
      });
    });

    it('cancelar sin cambios cierra; con cambios pide un segundo toque', async () => {
      const { fixture, componente } = montar();
      await fixture.whenStable();

      componente.startEdit();
      componente.cancelEdit();
      expect(componente.isEditing()).toBe(false);

      componente.startEdit();
      componente.form.controls.displayName.setValue('Otro nombre');
      componente.form.controls.displayName.markAsDirty();
      componente.cancelEdit();
      expect(componente.isEditing()).toBe(true);
      expect(componente.confirmDiscard()).toBe(true);

      componente.cancelEdit();
      expect(componente.isEditing()).toBe(false);
      expect(componente.confirmDiscard()).toBe(false);
    });

    it('no guarda con el nombre vacío y lo nombra en el aviso', async () => {
      const { fixture, componente, updateProfile } = montar();
      await fixture.whenStable();
      componente.startEdit();
      componente.form.controls.displayName.setValue('');

      componente.save();

      expect(updateProfile).not.toHaveBeenCalled();
      expect(componente.isEditing()).toBe(true);
    });

    it('guarda y cierra el modo edición', async () => {
      const { fixture, componente, updateProfile } = montar();
      await fixture.whenStable();
      componente.startEdit();
      componente.form.controls.displayName.setValue('Xaviel T.');
      componente.form.controls.phone.setValue('809-555-9999');

      componente.save();

      expect(updateProfile).toHaveBeenCalledWith({
        displayName: 'Xaviel T.',
        phone: '809-555-9999',
        location: 'Santiago',
      });
      expect(componente.isEditing()).toBe(false);
    });

    it('el nombre nuevo se refleja de inmediato, porque la senal es la de la sesión', async () => {
      const { fixture, componente } = montar();
      await fixture.whenStable();
      componente.startEdit();
      componente.form.controls.displayName.setValue('Nombre Nuevo');

      componente.save();
      await fixture.whenStable();

      // Es la misma senal que consume el navbar: si aquí cambia, allí también.
      expect(componente.user()?.displayName).toBe('Nombre Nuevo');
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nombre Nuevo');
    });

    it('cancelar no toca los datos', async () => {
      const { fixture, componente, updateProfile } = montar();
      await fixture.whenStable();
      componente.startEdit();
      componente.form.controls.displayName.setValue('Descartado');

      componente.cancelEdit();

      expect(updateProfile).not.toHaveBeenCalled();
      expect(componente.user()?.displayName).toBe('Xaviel Terrero');
    });
  });
});
