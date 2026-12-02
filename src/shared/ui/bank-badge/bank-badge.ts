import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { findBank, initialsOf } from '../../utils/bank-catalog';

/**
 * La insignia de un banco: su logo si el catálogo trae el archivo, y si no, las iniciales sobre el color de la marca.
 * Es decorativa (el nombre del banco va siempre al lado), por eso no lleva texto alternativo.
 */
@Component({
  selector: 'app-bank-badge',
  template: `
    @if (logo(); as src) {
      <img class="bb bb--img" [src]="src" alt="" width="28" height="28" loading="lazy" />
    } @else {
      <span class="bb" [style.background-color]="color()" aria-hidden="true">{{ initials() }}</span>
    }
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .bb {
      display: inline-flex; align-items: center; justify-content: center;
      width: 28px; height: 28px; border-radius: 8px;
      color: #fff; font-family: var(--font-body); font-size: 11px; font-weight: 800; letter-spacing: 0.2px;
    }
    .bb--img { object-fit: contain; background-color: #fff; padding: 2px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BankBadge {
  readonly bank = input.required<string>();

  private readonly info = computed(() => findBank(this.bank()));
  readonly logo = computed(() => this.info()?.logo ?? '');
  readonly color = computed(() => this.info()?.color ?? '#5b6573');
  readonly initials = computed(() => this.info()?.initials ?? initialsOf(this.bank()));
}
