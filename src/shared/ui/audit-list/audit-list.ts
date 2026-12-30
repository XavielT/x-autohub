import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FinanceAuditEntry } from '../../models/finance-audit.model';

/** La lista de cambios en el dinero, del más reciente al más viejo: cuándo, quién y qué. Solo presentación. */
@Component({
  selector: 'app-audit-list',
  imports: [DatePipe],
  template: `
    @if (entries().length === 0) {
      <p class="au__empty">{{ emptyText() }}</p>
    } @else {
      <ul class="au" aria-label="Cambios registrados">
        @for (e of entries(); track e.id) {
          <li class="au__row">
            <span class="au__when">{{ e.at | date: 'dd/MM/yyyy HH:mm' }}</span>
            <span class="au__what">{{ e.summary }}</span>
            <span class="au__who">{{ e.actorName || 'Sistema' }}</span>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: block; }
    .au { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
    .au__row { display: grid; grid-template-columns: 1fr; gap: 2px; padding: 8px 0; border-bottom: 1px solid rgba(127, 127, 127, 0.25); }
    .au__when { font-size: 0.8rem; opacity: 0.7; }
    .au__who { font-size: 0.8rem; opacity: 0.7; }
    .au__empty { margin: 0; opacity: 0.7; }
    @media (min-width: 720px) {
      .au__row { grid-template-columns: 150px 1fr 150px; gap: 12px; align-items: baseline; }
      .au__who { text-align: right; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditList {
  readonly entries = input.required<readonly FinanceAuditEntry[]>();
  readonly emptyText = input('Todavía no hay cambios registrados.');
}
