import {
  buildPreEmergent,
  formatRate,
  hasPreEmergentFields,
  normalizePreEmergent,
  normalizeProduct,
  parseRate,
  preEmergentOf,
  productAndRate,
  rateUnitLabel,
} from './preEmergent';

describe('parseRate', () => {
  it.each([
    ['0.37', 0.37],
    ['.37', 0.37],
    [' 1.5 ', 1.5],
    ['2', 2],
    ['2.', 2],
    ['0.125', 0.125],
    ['99', 99],
  ])('reads %p as %p', (text, value) => {
    expect(parseRate(text)).toBe(value);
  });

  it.each([
    ['0'],
    ['0.0'],
    ['100'],
    ['99.001'],
    ['abc'],
    ['0.1234'],
    ['1,5'],
    ['-1'],
    [''],
    ['.'],
    ['1e2'],
  ])('refuses %p', (text) => {
    expect(parseRate(text)).toBeNull();
  });
});

describe('product, units, and formatting', () => {
  it('trims a product, treats blank as none, and cuts it at 60', () => {
    expect(normalizeProduct('  Prodiamine 65 WDG ')).toBe('Prodiamine 65 WDG');
    expect(normalizeProduct('   ')).toBeUndefined();
    expect(normalizeProduct(42)).toBeUndefined();
    expect(normalizeProduct('x'.repeat(80))).toHaveLength(60);
  });

  it('labels units per 1,000 sq ft and drops trailing zeros', () => {
    expect(rateUnitLabel('floz_per_k')).toBe('fl oz / 1,000 sq ft');
    expect(formatRate({ value: 0.37, unit: 'oz_per_k' })).toBe('0.37 oz / 1,000 sq ft');
    expect(formatRate({ value: 2.5, unit: 'lb_per_k' })).toBe('2.5 lb / 1,000 sq ft');
    expect(formatRate({ value: 1 / 3, unit: 'lb_per_k' })).toBe('0.333 lb / 1,000 sq ft');
  });

  it('joins product and rate with " - ", either alone, or nothing', () => {
    const rate = { value: 0.37, unit: 'oz_per_k' as const };
    expect(productAndRate({ product: 'Prodiamine', rate })).toBe(
      'Prodiamine - 0.37 oz / 1,000 sq ft',
    );
    expect(productAndRate({ product: 'Prodiamine' })).toBe('Prodiamine');
    expect(productAndRate({ rate })).toBe('0.37 oz / 1,000 sq ft');
    expect(productAndRate({ wateredIn: true })).toBe('');
  });
});

describe('buildPreEmergent', () => {
  it('keeps what was entered and drops empty parts', () => {
    expect(
      buildPreEmergent({ product: ' Barricade ', rate: 0.37, unit: 'oz_per_k', wateredIn: false }),
    ).toEqual({ product: 'Barricade', rate: { value: 0.37, unit: 'oz_per_k' }, wateredIn: false });
    expect(buildPreEmergent({ product: '', rate: null, unit: 'lb_per_k' })).toBeUndefined();
    expect(buildPreEmergent({ rate: 1.5, unit: 'lb_per_k' })).toEqual({
      rate: { value: 1.5, unit: 'lb_per_k' },
    });
  });

  it('never defaults watered in', () => {
    expect(buildPreEmergent({ product: 'X' })).toEqual({ product: 'X' });
  });
});

describe('preEmergentOf (tolerant read)', () => {
  const pre = (preEmergent: unknown) => ({ job: 'pre_emergent', preEmergent });

  it('reads a well-formed record', () => {
    expect(
      preEmergentOf(
        pre({ product: 'Dimension', rate: { value: 0.5, unit: 'floz_per_k' }, wateredIn: true }),
      ),
    ).toEqual({ product: 'Dimension', rate: { value: 0.5, unit: 'floz_per_k' }, wateredIn: true });
  });

  it('is empty for any other job, even when a stray field is stored', () => {
    expect(preEmergentOf({ preEmergent: { product: 'X' } })).toEqual({});
    expect(preEmergentOf({ job: 'leaf_cleanup', preEmergent: { product: 'X' } })).toEqual({});
  });

  it('drops each malformed part and keeps the rest', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      preEmergentOf(
        pre({ product: '  ', rate: { value: 0.5, unit: 'kg_per_ha' }, wateredIn: 'yes' }),
      ),
    ).toEqual({});
    expect(preEmergentOf(pre({ product: 'X', rate: { value: -1, unit: 'lb_per_k' } }))).toEqual({
      product: 'X',
    });
    expect(preEmergentOf(pre({ rate: 3 }))).toEqual({});
    expect(preEmergentOf(pre('Prodiamine'))).toEqual({});
    expect(preEmergentOf(pre([1]))).toEqual({});
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('normalizes for storage and says when anything is there', () => {
    expect(normalizePreEmergent({ product: ' X ', junk: 1 })).toEqual({ product: 'X' });
    expect(normalizePreEmergent({})).toBeUndefined();
    expect(normalizePreEmergent(undefined)).toBeUndefined();
    expect(hasPreEmergentFields(pre({ wateredIn: false }))).toBe(true);
    expect(hasPreEmergentFields(pre({}))).toBe(false);
  });
});

describe('rate edge cases', () => {
  it('a stored rate with more than 3 decimals loads rounded, one too small to keep is dropped', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const pre = (value: number) => ({
      job: 'pre_emergent',
      preEmergent: { rate: { value, unit: 'lb_per_k' } },
    });
    expect(preEmergentOf(pre(0.3755)).rate).toEqual({ value: 0.376, unit: 'lb_per_k' });
    expect(preEmergentOf(pre(1e-7)).rate).toBeUndefined();
    warn.mockRestore();
  });
});
