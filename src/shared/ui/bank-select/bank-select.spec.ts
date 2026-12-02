import { TestBed } from '@angular/core/testing';

import { BankSelect } from './bank-select';
import { BankBadge } from '../bank-badge/bank-badge';
import { DR_BANKS, bankOptions, findBank } from '../../utils/bank-catalog';

describe('bank-catalog', () => {
  it('encuentra un banco por nombre o por alias, sin importar tildes ni mayúsculas', () => {
    expect(findBank('Banreservas')?.slug).toBe('banreservas');
    expect(findBank('popular')?.name).toBe('Banco Popular');
    expect(findBank('BHD León')?.name).toBe('BHD');
    expect(findBank('asociacion popular')?.slug).toBe('apap');
    expect(findBank('Banco Que No Existe')).toBeUndefined();
  });

  it('un banco guardado que no está en el catálogo queda como opción', () => {
    expect(bankOptions('Banco Que No Existe').map((o) => o.name)).toContain('Banco Que No Existe');
    expect(bankOptions('popular')).toHaveLength(DR_BANKS.length);
    expect(bankOptions('')).toHaveLength(DR_BANKS.length);
  });
});

describe('BankSelect', () => {
  function montar(value = '') {
    const fixture = TestBed.createComponent(BankSelect);
    fixture.componentRef.setInput('value', value);
    const changes: string[] = [];
    fixture.componentInstance.valueChange.subscribe((v) => changes.push(v));
    fixture.detectChanges();
    return { fixture, changes, el: fixture.nativeElement as HTMLElement };
  }

  it('abre la lista con una opción por banco, cada una con su insignia', () => {
    const { fixture, el } = montar();

    el.querySelector<HTMLButtonElement>('.bs__btn')!.click();
    fixture.detectChanges();

    const options = el.querySelectorAll('[role="option"]');
    expect(options).toHaveLength(DR_BANKS.length);
    expect(el.querySelectorAll('[role="option"] app-bank-badge')).toHaveLength(DR_BANKS.length);
  });

  it('elegir una opción emite el nombre y cierra la lista', () => {
    const { fixture, changes, el } = montar();

    el.querySelector<HTMLButtonElement>('.bs__btn')!.click();
    fixture.detectChanges();
    el.querySelectorAll<HTMLElement>('[role="option"]')[2].click();
    fixture.detectChanges();

    expect(changes).toEqual(['BHD']);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('se maneja con el teclado: flechas, Enter y Escape', () => {
    const { fixture, changes, el } = montar();
    const btn = el.querySelector<HTMLButtonElement>('.bs__btn')!;
    const key = (k: string) => {
      btn.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };

    key('ArrowDown');
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
    key('ArrowDown');
    key('Enter');
    expect(changes).toEqual([DR_BANKS[1].name]);

    key('ArrowDown');
    key('Escape');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('muestra el nombre del catálogo cuando el texto guardado era un alias', () => {
    const { el } = montar('popular');

    expect(el.querySelector('.bs__btn .bs__name')?.textContent).toContain('Banco Popular');
  });
});

describe('logos de los bancos', () => {
  it('Banreservas, Popular y BHD llevan su logo, con la ruta relativa a la base', () => {
    for (const name of ['Banreservas', 'Banco Popular', 'BHD']) {
      expect(findBank(name)?.logo, name).toMatch(/^assets\/banks\/[a-z-]+\.png$/);
    }
  });

  it('todo logo del catálogo es una ruta relativa a la base dentro de assets/banks', () => {
    const conLogo = DR_BANKS.filter((b) => b.logo);
    expect(conLogo.length).toBeGreaterThanOrEqual(11);
    for (const b of conLogo) expect(b.logo, b.name).toMatch(/^assets\/banks\/[a-z-]+\.(png|svg)$/);
  });

  it('la insignia pinta el logo cuando el banco lo tiene y las iniciales cuando no', () => {
    const conLogo = TestBed.createComponent(BankBadge);
    conLogo.componentRef.setInput('bank', 'popular');
    conLogo.detectChanges();
    expect(conLogo.nativeElement.querySelector('img')?.getAttribute('src')).toBe('assets/banks/popular.png');

    const sinLogo = TestBed.createComponent(BankBadge);
    sinLogo.componentRef.setInput('bank', 'Citibank');
    sinLogo.detectChanges();
    expect(sinLogo.nativeElement.querySelector('img')).toBeNull();
    expect(sinLogo.nativeElement.textContent).toContain('CT');
  });
});
