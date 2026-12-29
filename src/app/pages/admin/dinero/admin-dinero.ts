import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { BusinessDocumentService } from '../../../../shared/services/business-document.service';
import { PurchaseService } from '../../../../shared/services/purchase.service';
import { BusinessDocument } from '../../../../shared/models/business-document.model';
import { Purchase } from '../../../../shared/models/purchase.model';
import { todayIso } from '../../../../shared/utils/document-totals';
import { moneySnapshot } from '../../../../shared/utils/money-snapshot';

/**
 * "Dinero pendiente": una franja de `/admin` con lo que te deben, lo vencido, lo que falta por facturar y lo que debes a
 * proveedores, cada cifra con su enlace. Es la foto de **hoy**. Si algo no carga (sin permiso, sin red) la franja no se
 * pinta: nunca estorba al resto del panel.
 */
@Component({
  selector: 'app-admin-dinero',
  imports: [DecimalPipe, RouterLink],
  templateUrl: './admin-dinero.html',
  styleUrl: './admin-dinero.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDinero implements OnInit {
  private readonly documentsApi = inject(BusinessDocumentService);
  private readonly purchasesApi = inject(PurchaseService);

  private readonly documents = signal<BusinessDocument[] | null>(null);
  private readonly purchases = signal<Purchase[]>([]);
  private readonly today = todayIso();

  readonly snapshot = computed(() => {
    const documents = this.documents();
    return documents === null ? null : moneySnapshot(documents, this.purchases(), this.today);
  });

  /** ¿Hay algo que mostrar? Con todo en cero la franja sobra. */
  readonly hasAnything = computed(() => {
    const s = this.snapshot();
    return !!s && (s.receivableCount > 0 || s.toBillCount > 0 || s.payableCount > 0);
  });

  ngOnInit(): void {
    // Las compras son un extra: si fallan, la franja sigue con lo demás.
    forkJoin({
      documents: this.documentsApi.list(),
      purchases: this.purchasesApi.list().pipe(catchError(() => of([] as Purchase[]))),
    })
      .pipe(catchError(() => of(null)))
      .subscribe((result) => {
        if (!result) return;
        this.documents.set(result.documents);
        this.purchases.set(result.purchases);
      });
  }
}
