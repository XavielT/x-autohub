import { budgetState, targetProgress, targetsFromInputs, validateTargetInputs } from './finance-targets';

describe('metas: avance', () => {
  it('calcula el por ciento, lo que falta y cuánto se pasó', () => {
    expect(targetProgress(30000, 100000)).toEqual({ actual: 30000, target: 100000, percent: 30, remaining: 70000, over: 0 });
    expect(targetProgress(125000, 100000)).toEqual({ actual: 125000, target: 100000, percent: 125, remaining: 0, over: 25000 });
    expect(targetProgress(100000, 100000)).toMatchObject({ percent: 100, remaining: 0, over: 0 });
  });

  it('un monto negativo cuenta como cero y una meta de cero no divide por cero', () => {
    expect(targetProgress(-50, 100)).toMatchObject({ actual: 0, percent: 0 });
    expect(targetProgress(10, 0).percent).toBe(0);
  });

  it('el presupuesto está bien, cerca (desde 80 %) o pasado', () => {
    expect(budgetState(targetProgress(79, 100))).toBe('bien');
    expect(budgetState(targetProgress(80, 100))).toBe('cerca');
    expect(budgetState(targetProgress(100, 100))).toBe('cerca');
    expect(budgetState(targetProgress(100.01, 100))).toBe('pasado');
  });
});

describe('metas: lo que se escribe', () => {
  it('vacío, cero o inválido es "sin meta"; el resto se redondea a centavos', () => {
    expect(targetsFromInputs({ income: '150,000.5', alquiler: '25000', repuestos: '', nomina: '0', otros: 'abc', marketing: '  ' })).toEqual({
      income: 150000.5,
      alquiler: 25000,
    });
  });

  it('un texto que no es monto o es negativo se rechaza con un aviso en vez de borrarse', () => {
    expect(validateTargetInputs({ income: '100000', alquiler: '' })).toBeNull();
    expect(validateTargetInputs({ income: 'mucho' })).toMatch(/solo montos/);
    expect(validateTargetInputs({ alquiler: '-5' })).toMatch(/solo montos/);
  });
});
