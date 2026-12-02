import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { downloadBankAccountsPdf } from '../../../../shared/utils/bank-accounts-pdf';
import { BusinessProfile, EMPTY_BUSINESS_PROFILE } from '../../../../shared/models/business-document.model';
import { SiteSettingsService } from '../../../../shared/services/site-settings.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { BankAccount } from '../../../../shared/models/order.model';
import { OUTSIDE_DR_MESSAGE } from '../../../../shared/models/maps.model';
import { MapsService } from '../../../../shared/services/maps.service';
import { googleMapsUrl } from '../../../../shared/utils/maps-link';
import { BankSelect } from '../../../../shared/ui/bank-select/bank-select';
import { AdminIaPanel } from './admin-ia-panel';

/** Una cuenta mientras se edita: los campos son texto libre hasta que se guarda. */
interface AccountDraft {
  bank: string;
  holder: string;
  number: string;
  type: string;
  isExample: boolean;
}

const ACCOUNT_TYPES = ['Corriente', 'Ahorro', 'Nómina'];

const emptyAccount =(): AccountDraft => ({ bank: '', holder: '', number: '', type: 'Corriente', isExample: false });

/**
 * Ajustes del sitio: **a dónde transfieren los clientes** y **dónde retiran**.
 *
 * Las cuentas y la dirección de retiro nacen con un valor de ejemplo (migración
 * 0018) marcado como tal. Mientras sigan siendo de ejemplo, el sitio público no
 * las muestra y cae a "te enviamos los datos por WhatsApp": un cliente que
 * transfiere a una cuenta inventada es peor que uno que espera. Aquí se
 * reemplazan por las reales.
 *
 * (Hasta la fase 6 había aquí un interruptor para los números del contador del
 * home. El pivote quitó ese contador y el interruptor se fue con él.)
 */
@Component({
  selector: 'app-admin-ajustes',
  imports: [AdminIaPanel, RouterLink, BankSelect],
  templateUrl: './admin-ajustes.html',
  styleUrl: './admin-ajustes.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAjustes implements OnInit {
  private readonly settings = inject(SiteSettingsService);
  private readonly toast = inject(ToastService);
  private readonly maps = inject(MapsService);

  readonly accounts = signal<AccountDraft[]>([]);
  readonly isSavingAccounts = signal(false);
  readonly pickupAddress = signal('');
  readonly pickupHours = signal('');
  /** El valor de retiro que hay guardado todavía es el de ejemplo. */
  readonly pickupIsExample = signal(false);
  readonly isSavingPickup = signal(false);

  /** Dónde queda el taller en el mapa (lo que "Cómo llegar" y los datos estructurados usan). `null` = solo el texto. */
  readonly pickupPoint = signal<{ lat: number; lng: number; placeId?: string } | null>(null);
  readonly isLocatingPickup = signal(false);
  readonly pickupNote = signal('');
  readonly pickupMapsUrl = computed(() => googleMapsUrl(this.pickupPoint(), this.pickupAddress()));

  /** Mientras todas las cuentas guardadas sean de ejemplo, el sitio no muestra ninguna. */
  readonly onlyExampleAccounts = computed(
    () => this.accounts().length > 0 && this.accounts().every((a) => a.isExample),
  );

  /** Las cuentas reales (sin las de ejemplo) tal como están en el formulario: lo que lleva el PDF. */
  readonly realAccounts = computed(() => this.accounts().filter((a) => !a.isExample && a.bank.trim() && a.number.trim()));

  /** Razón social y RNC (`business_profile`): salen en el PDF de cuentas y en el encabezado de las facturas. */
  readonly business = signal<BusinessProfile>({ ...EMPTY_BUSINESS_PROFILE });
  readonly isSavingBusiness = signal(false);

  setBusinessField(field: 'legalName' | 'rnc', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.business.update((b) => ({ ...b, [field]: value }));
  }

  saveBusiness(): void {
    if (this.isSavingBusiness()) return;
    this.isSavingBusiness.set(true);
    this.settings.setBusinessProfile(this.business()).subscribe({
      next: () => {
        this.isSavingBusiness.set(false);
        this.toast.show('Datos de la empresa guardados.');
      },
      error: () => {
        this.isSavingBusiness.set(false);
        this.toast.show('No pudimos guardar los datos de la empresa.', 'error');
      },
    });
  }

  downloadAccountsPdf(): Promise<void> {
    return downloadBankAccountsPdf(this.realAccounts(), { legalName: this.business().legalName, rnc: this.business().rnc });
  }

  ngOnInit(): void {
    this.settings.getBusinessProfile().subscribe({ next: (profile) => this.business.set(profile), error: () => undefined });
    this.settings.getBankAccounts().subscribe({
      next: (accounts) => this.accounts.set(accounts.map(toDraft)),
      error: () => this.toast.show('No pudimos leer las cuentas bancarias.', 'error'),
    });

    this.settings.getPickupAddress().subscribe({
      next: (pickup) => {
        this.pickupAddress.set(pickup?.address ?? '');
        this.pickupHours.set(pickup?.hours ?? '');
        this.pickupIsExample.set(pickup?.isExample ?? false);
        this.pickupPoint.set(pickup?.lat !== undefined && pickup.lng !== undefined ? { lat: pickup.lat, lng: pickup.lng, placeId: pickup.placeId } : null);
      },
      error: () => this.toast.show('No pudimos leer la dirección de retiro.', 'error'),
    });
  }

  // --- Cuentas bancarias ---------------------------------------------------

  addAccount(): void {
    this.accounts.update((list) => [...list, emptyAccount()]);
  }

  removeAccount(index: number): void {
    this.accounts.update((list) => list.filter((_, i) => i !== index));
  }

  /** Los tipos de cuenta; si una cuenta guardada trae otro texto (de antes del selector), se conserva como opción. */
  typeOptions(current: string): string[] {
    return current && !ACCOUNT_TYPES.includes(current) ? [...ACCOUNT_TYPES, current] : ACCOUNT_TYPES;
  }

  setAccountValue(index: number, field: 'bank' | 'type', value: string): void {
    this.accounts.update((list) => list.map((a, i) => (i === index ? { ...a, [field]: value } : a)));
  }

  setAccountField(index: number, field: 'bank' | 'holder' | 'number' | 'type', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.accounts.update((list) => list.map((a, i) => (i === index ? { ...a, [field]: value } : a)));
  }

  saveAccounts(): void {
    if (this.isSavingAccounts()) return;

    const incomplete = this.accounts().some((a) => !a.bank.trim() || !a.number.trim() || !a.holder.trim());
    if (incomplete) {
      this.toast.show('Cada cuenta necesita banco, titular y número.', 'error');
      return;
    }

    this.isSavingAccounts.set(true);
    this.settings.setBankAccounts(this.accounts().map(toAccount)).subscribe({
      next: () => {
        this.isSavingAccounts.set(false);
        // Al guardar dejan de ser de ejemplo: lo que se escribe aqui es real.
        this.accounts.update((list) => list.map((a) => ({ ...a, isExample: false })));
        this.toast.show('Cuentas guardadas. Los clientes ya las ven al hacer su pedido.');
      },
      error: (err: unknown) => {
        this.isSavingAccounts.set(false);
        this.toast.show('No pudimos guardar las cuentas.', 'error');
        console.error(err);
      },
    });
  }

  // --- Direccion de retiro -------------------------------------------------

  setPickupField(field: 'address' | 'hours', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    (field === 'address' ? this.pickupAddress : this.pickupHours).set(value);
    // Si la dirección cambia, el punto guardado ya no es de ella: hay que volver a ubicarla.
    if (field === 'address' && this.pickupPoint()) {
      this.pickupPoint.set(null);
      this.pickupNote.set('Cambiaste la dirección: vuelve a ubicarla en el mapa.');
    }
  }

  /** Busca la dirección escrita con Google (edge `maps-geocode`) y guarda el punto en el borrador; se publica al "Guardar la dirección". */
  locatePickup(): void {
    if (this.isLocatingPickup()) return;
    this.pickupNote.set('');
    this.isLocatingPickup.set(true);

    this.maps.search(this.pickupAddress()).subscribe((lookup) => {
      this.isLocatingPickup.set(false);
      if (lookup.kind === 'found') {
        this.pickupPoint.set({ lat: lookup.point.lat, lng: lookup.point.lng, placeId: lookup.point.placeId ?? undefined });
        this.pickupNote.set(lookup.point.confidence === 'alta' ? '' : 'El punto es aproximado: compruébalo en Google Maps antes de guardar.');
      } else {
        this.pickupNote.set(lookup.kind === 'outside' ? OUTSIDE_DR_MESSAGE : 'No encontramos esa dirección (o el servicio de mapas no está disponible). Se guarda solo el texto.');
      }
    });
  }

  clearPickupPoint(): void {
    this.pickupPoint.set(null);
    this.pickupNote.set('');
  }

  savePickup(): void {
    if (this.isSavingPickup()) return;

    if (!this.pickupAddress().trim()) {
      this.toast.show('Escribe la dirección donde se retira.', 'error');
      return;
    }

    this.isSavingPickup.set(true);
    const point = this.pickupPoint();
    this.settings.setPickupAddress({ address: this.pickupAddress(), hours: this.pickupHours(), lat: point?.lat, lng: point?.lng, placeId: point?.placeId }).subscribe({
      next: () => {
        this.isSavingPickup.set(false);
        this.pickupIsExample.set(false);
        this.toast.show('Dirección de retiro guardada.');
      },
      error: (err: unknown) => {
        this.isSavingPickup.set(false);
        this.toast.show('No pudimos guardar la dirección.', 'error');
        console.error(err);
      },
    });
  }
}

const toDraft = (a: BankAccount): AccountDraft => ({ ...a });

const toAccount = (a: AccountDraft): BankAccount => ({ ...a });
