import { DOCUMENT } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { SupabaseService } from '../../core/supabase/supabase.service';
import { AuthService } from './auth.service';

const VISITOR_KEY = 'x-autohub.visitor';
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp/i;

/** La ruta sin parámetros ni ancla: solo se cuenta qué página se vio, nunca qué se buscó. */
export function trackablePath(url: string): string | null {
  const path = url.split('#')[0].split('?')[0] || '/';
  if (!path.startsWith('/') || path.startsWith('/admin')) return null;
  return path;
}

/** `movil`, `tablet` o `escritorio`, por el ancho de la ventana. */
export function deviceOf(width: number): 'movil' | 'tablet' | 'escritorio' {
  return width < 600 ? 'movil' : width < 1024 ? 'tablet' : 'escritorio';
}

/**
 * Cuenta las visitas del sitio, sin cookies ni IP: cada página vista manda a la base su ruta (sin parámetros), de qué sitio vino
 * y qué tipo de aparato es, con un número al azar que el navegador guarda para saber cuántos visitantes distintos hay.
 *
 * No cuenta: el panel (`/admin`), a quien trabaja en el sitio (admin o moderador), a quien pide que no lo rastreen (Do Not Track),
 * a los robots ni el prerenderizado. Es un extra: si falla, el sitio sigue igual y no se avisa de nada.
 */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly router = inject(Router);
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private started = false;
  private last = '';

  start(): void {
    if (this.started || !this.isBrowser || this.supabase.shouldUseMockData()) return;
    const nav = this.doc.defaultView?.navigator;
    if (!nav || nav.webdriver || nav.doNotTrack === '1' || BOT.test(nav.userAgent)) return;
    this.started = true;
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => this.track(e.urlAfterRedirects));
  }

  private track(url: string): void {
    const path = trackablePath(url);
    if (!path || path === this.last) return;
    this.last = path;
    // Hasta que se restaura la sesión no se sabe si es alguien del equipo: se espera para no contar sus visitas.
    void this.auth.whenReady().then(() => {
      if (this.auth.isAdmin() || this.auth.isModerator()) return;
      this.send(path);
    });
  }

  private send(path: string): void {
    const view = this.doc.defaultView;
    let referrer = '';
    try {
      const ref = this.doc.referrer ? new URL(this.doc.referrer) : null;
      if (ref && ref.host !== view?.location.host) referrer = ref.host;
    } catch {
      referrer = '';
    }

    void Promise.resolve(
      this.supabase.db.rpc('track_page_view', { p_path: path, p_referrer: referrer, p_visitor: this.visitorId(), p_device: deviceOf(view?.innerWidth ?? 1200) }),
    ).catch(() => undefined);
  }

  /** Un número al azar por navegador: dice cuántos visitantes distintos hay, no quién es cada uno. */
  private visitorId(): string {
    try {
      const storage = this.doc.defaultView?.localStorage;
      let id = storage?.getItem(VISITOR_KEY) ?? '';
      if (!id) {
        id = crypto.randomUUID();
        storage?.setItem(VISITOR_KEY, id);
      }
      return id;
    } catch {
      return crypto.randomUUID();
    }
  }
}
