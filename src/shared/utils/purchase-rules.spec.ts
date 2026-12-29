import { Purchase, PurchaseDraft } from '../models/purchase.model';
import { filledItems, isPayable, isReceivable, payableTotal, stockUnits, purchaseTotal, validatePurchaseDraft, validateSupplierDraft } from './purchase-rules';

const draft = (over: Partial<PurchaseDraft> = {}): PurchaseDraft => ({
  id: null,
  supplierId: 's1',
  date: '2026-12-10',
  reference: '',
  items: [{ description: 'Pastillas', quantity: 2, unitCost: 1500.5 }],
  status: 'pedida',
  note: '',
  ...over,
});

const purchase = (over: Partial<Purchase> = {}): Purchase => ({
  id: 'p',
  supplierId: 's1',
  date: '2026-12-10',
  reference: '',
  items: [],
  total: 1000,
  status: 'pedida',
  expenseId: null,
  stockReceivedAt: null,
  note: '',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});

describe('compras: total y reglas', () => {
  it('el total suma cantidad por costo, redondeado por línea como la base', () => {
    expect(purchaseTotal([{ description: 'a', quantity: 2, unitCost: 1500.5 }, { description: 'b', quantity: 1, unitCost: 200 }])).toBe(3201);
    expect(purchaseTotal([{ description: 'a', quantity: 3, unitCost: 0.335 }])).toBe(1.01);
    expect(purchaseTotal([])).toBe(0);
  });

  it('una línea en blanco no cuenta', () => {
    expect(filledItems([{ description: '', quantity: 1, unitCost: 0 }, { description: 'x', quantity: 1, unitCost: 5 }])).toHaveLength(1);
  });

  it('valida proveedor, fecha y líneas', () => {
    expect(validatePurchaseDraft(draft())).toBeNull();
    expect(validatePurchaseDraft(draft({ supplierId: '' }))).toMatch(/proveedor/);
    expect(validatePurchaseDraft(draft({ date: 'ayer' }))).toMatch(/fecha/);
    expect(validatePurchaseDraft(draft({ items: [{ description: '', quantity: 1, unitCost: 50 }] }))).toMatch(/descripción/);
    expect(validatePurchaseDraft(draft({ items: [{ description: 'x', quantity: 0, unitCost: 5 }] }))).toMatch(/cantidad/);
    expect(validatePurchaseDraft(draft({ items: [{ description: 'x', quantity: 1, unitCost: -5 }] }))).toMatch(/negativo/);
  });

  it('una compra sin líneas se puede guardar (el total queda en cero)', () => {
    expect(validatePurchaseDraft(draft({ items: [{ description: '', quantity: 1, unitCost: 0 }] }))).toBeNull();
  });

  it('el proveedor necesita nombre', () => {
    expect(validateSupplierDraft({ id: null, name: '  ', phone: '', rnc: '', note: '', isActive: true })).toMatch(/nombre/);
    expect(validateSupplierDraft({ id: null, name: 'X', phone: '', rnc: '', note: '', isActive: true })).toBeNull();
  });

  it('solo se paga lo que falta por pagar, no está cancelado y tiene monto', () => {
    expect(isPayable(purchase())).toBe(true);
    expect(isPayable(purchase({ expenseId: 'e' }))).toBe(false);
    expect(isPayable(purchase({ status: 'cancelada' }))).toBe(false);
    expect(isPayable(purchase({ total: 0 }))).toBe(false);
  });

  it('lo que se debe suma las no pagadas y no canceladas', () => {
    expect(payableTotal([purchase({ total: 100 }), purchase({ total: 50, status: 'recibida' }), purchase({ total: 999, expenseId: 'e' }), purchase({ total: 70, status: 'cancelada' })])).toBe(150);
  });
  it('las unidades a sumar son las de las líneas enlazadas a un producto', () => {
    expect(stockUnits([{ description: 'a', quantity: 3, unitCost: 1, partId: 7 }, { description: 'flete', quantity: 1, unitCost: 300 }, { description: 'b', quantity: 2, unitCost: 1, partId: 8, variantId: 2 }])).toBe(5);
    expect(stockUnits([])).toBe(0);
  });

  it('solo se recibe una compra pedida cuyo stock no se ha tocado', () => {
    expect(isReceivable(purchase())).toBe(true);
    expect(isReceivable(purchase({ status: 'recibida' }))).toBe(false);
    expect(isReceivable(purchase({ status: 'cancelada' }))).toBe(false);
    expect(isReceivable(purchase({ stockReceivedAt: new Date() }))).toBe(false);
  });

  it('una línea con producto exige cantidad entera', () => {
    const d = (quantity: number, partId?: number): PurchaseDraft => ({ id: null, supplierId: 's', date: '2026-12-01', reference: '', status: 'pedida', note: '', items: [{ description: 'x', quantity, unitCost: 1, partId }] });
    expect(validatePurchaseDraft(d(1.5, 4))).toMatch(/entera/);
    expect(validatePurchaseDraft(d(1.5))).toBeNull();
    expect(validatePurchaseDraft(d(2, 4))).toBeNull();
  });
});
