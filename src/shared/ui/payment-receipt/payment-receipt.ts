import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { BusinessProfile, DocumentDraft, PAYMENT_METHOD_LABELS } from '../../models/business-document.model';
import { receiptOf } from '../../utils/document-payments';
import { computeTotals } from '../../utils/document-totals';

/**
 * El recibo de un abono de una factura: la constancia que se le da al cliente de lo que pagó ese día.
 *
 * Es solo presentación y se imprime con la misma clase `.doc-sheet` que la factura (el CSS global de impresión la deja sola en la página).
 * Su número es el de la factura y el lugar del abono (`FAC-0003-2`); no es un consecutivo fiscal.
 */
@Component({
  selector: 'app-payment-receipt',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './payment-receipt.html',
  styleUrl: './payment-receipt.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentReceipt {
  readonly doc = input.required<DocumentDraft>();
  /** `FAC-0003`. */
  readonly code = input('');
  readonly paymentId = input.required<string>();
  readonly profile = input.required<BusinessProfile>();

  readonly methodLabels = PAYMENT_METHOD_LABELS;
  /** El total de la factura, calculado como en la hoja (sin las líneas vacías). */
  readonly total = computed(() => computeTotals({ ...this.doc(), items: this.doc().items.filter((i) => i.description.trim()) }).total);
  readonly receipt = computed(() => receiptOf(this.total(), this.doc().payments, this.paymentId()));
  readonly number = computed(() => {
    const r = this.receipt();
    return r && this.code() ? `${this.code()}-${r.number}` : '';
  });
}
