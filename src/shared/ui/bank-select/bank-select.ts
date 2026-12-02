import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { BankInfo, bankOptions, findBank } from '../../utils/bank-catalog';
import { BankBadge } from '../bank-badge/bank-badge';

let nextId = 0;

/**
 * Selector de banco con su insignia en cada opción (un `<select>` nativo no puede pintar imágenes).
 * Es un combobox de solo selección: el botón abre una lista, y se maneja con teclado (flechas, Inicio/Fin, Enter, Esc).
 * Si la cuenta trae un banco que no está en el catálogo (de antes del selector), ese texto queda como opción.
 */
@Component({
  selector: 'app-bank-select',
  imports: [BankBadge],
  templateUrl: './bank-select.html',
  styleUrl: './bank-select.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BankSelect {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly value = input('');
  readonly label = input('Banco');
  readonly valueChange = output<string>();

  protected readonly listId = `bank-select-${nextId++}`;
  readonly open = signal(false);
  readonly active = signal(0);

  readonly options = computed(() => bankOptions(this.value()));
  /** El nombre tal como se guarda: el del catálogo si el texto era un alias ("popular" → "Banco Popular"). */
  readonly display = computed(() => findBank(this.value())?.name ?? this.value().trim());

  toggle(): void {
    if (this.open()) this.open.set(false);
    else this.openList();
  }

  choose(option: BankInfo): void {
    this.valueChange.emit(option.name);
    this.open.set(false);
  }

  onKey(event: KeyboardEvent): void {
    const count = this.options().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.open()) this.openList();
        else this.active.update((i) => Math.min(i + 1, count - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!this.open()) this.openList();
        else this.active.update((i) => Math.max(i - 1, 0));
        break;
      case 'Home':
        if (this.open()) { event.preventDefault(); this.active.set(0); }
        break;
      case 'End':
        if (this.open()) { event.preventDefault(); this.active.set(count - 1); }
        break;
      case 'Enter':
      case ' ':
        if (this.open()) {
          event.preventDefault();
          const option = this.options()[this.active()];
          if (option) this.choose(option);
        }
        break;
      case 'Escape':
        if (this.open()) { event.preventDefault(); this.open.set(false); }
        break;
      case 'Tab':
        this.open.set(false);
        break;
    }
  }

  /** Un clic fuera cierra la lista. */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  private openList(): void {
    const index = this.options().findIndex((o) => o.name === this.display());
    this.active.set(index >= 0 ? index : 0);
    this.open.set(true);
  }

  protected optionId(index: number): string {
    return `${this.listId}-${index}`;
  }
}
