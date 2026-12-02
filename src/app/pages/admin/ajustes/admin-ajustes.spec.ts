import { TestBed } from '@angular/core/testing';

import { AdminAjustes } from './admin-ajustes';

describe('AdminAjustes (/admin/ajustes): cuentas bancarias', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  async function montar() {
    const fixture = TestBed.createComponent(AdminAjustes);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('el tipo de cuenta es un select con Corriente, Ahorro y Nómina', async () => {
    const { fixture, c, el } = await montar();

    c.addAccount();
    fixture.detectChanges();

    const select = el.querySelector<HTMLSelectElement>('.adm-set__account select');
    expect(select).toBeTruthy();
    expect(Array.from(select!.options).map((o) => o.value)).toEqual(['Corriente', 'Ahorro', 'Nómina']);
    expect(el.querySelector('.adm-set__account input[placeholder="Corriente"]')).toBeNull();
  });

  it('el banco es un selector con logos, no un campo libre', async () => {
    const { fixture, c, el } = await montar();

    c.addAccount();
    fixture.detectChanges();
    const index = c.accounts().length - 1;

    const bankSelect = el.querySelectorAll<HTMLElement>('.adm-set__account app-bank-select')[index];
    expect(bankSelect).toBeTruthy();
    expect(el.querySelector('.adm-set__account input[placeholder="Banco Popular"]')).toBeNull();

    bankSelect.querySelector<HTMLButtonElement>('.bs__btn')!.click();
    fixture.detectChanges();
    bankSelect.querySelectorAll<HTMLElement>('[role="option"]')[0].click();
    fixture.detectChanges();

    expect(c.accounts()[index].bank).toBe('Banreservas');
  });

  it('elegir un tipo lo guarda en la cuenta', async () => {
    const { fixture, c, el } = await montar();

    c.addAccount();
    fixture.detectChanges();
    const index = c.accounts().length - 1;

    const select = el.querySelectorAll<HTMLSelectElement>('.adm-set__account select')[index];
    select.value = 'Ahorro';
    select.dispatchEvent(new Event('change'));

    expect(c.accounts()[index].type).toBe('Ahorro');
  });

  it('un tipo guardado antes del selector se conserva como opción', async () => {
    const { c } = await montar();

    expect(c.typeOptions('Corriente')).toEqual(['Corriente', 'Ahorro', 'Nómina']);
    expect(c.typeOptions('Cuenta de ahorros')).toEqual(['Corriente', 'Ahorro', 'Nómina', 'Cuenta de ahorros']);
  });
});
