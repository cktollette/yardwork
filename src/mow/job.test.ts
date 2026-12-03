import {
  isLeafCleanup,
  leafCleanupBadgeLabels,
  leafCleanupSummary,
  leafMethodsOf,
  normalizeLeafMethods,
  sessionJob,
} from './job';

describe('sessionJob (tolerant read)', () => {
  it('reads an absent job as a mow: every record before v16', () => {
    expect(sessionJob({})).toBe('mow');
    expect(isLeafCleanup({})).toBe(false);
  });

  it('reads only the exact stored value as a leaf cleanup', () => {
    expect(sessionJob({ job: 'leaf_cleanup' })).toBe('leaf_cleanup');
    expect(isLeafCleanup({ job: 'leaf_cleanup' })).toBe(true);
  });

  it('reads anything malformed as a mow, never throws', () => {
    for (const job of ['mow', 'Leaf_Cleanup', 'leaf', '', 0, 1, null, {}, ['leaf_cleanup']]) {
      expect(sessionJob({ job })).toBe('mow');
    }
  });
});

describe('normalizeLeafMethods', () => {
  it('dedupes and forces canonical order', () => {
    expect(normalizeLeafMethods(['mulching_mower', 'sweeper', 'mulching_mower'])).toEqual([
      'sweeper',
      'mulching_mower',
    ]);
  });

  it('drops unknown values and non-arrays; empty reads as undefined, never []', () => {
    expect(normalizeLeafMethods(['rake', 'blower', 7, null])).toEqual(['blower']);
    expect(normalizeLeafMethods(['rake'])).toBeUndefined();
    expect(normalizeLeafMethods([])).toBeUndefined();
    expect(normalizeLeafMethods(undefined)).toBeUndefined();
    expect(normalizeLeafMethods('blower')).toBeUndefined();
    expect(normalizeLeafMethods({ 0: 'blower' })).toBeUndefined();
  });
});

describe('leafMethodsOf / labels', () => {
  it('a mow has no methods, even if a malformed record carries some', () => {
    expect(leafMethodsOf({ leafMethods: ['blower'] })).toEqual([]);
    expect(leafCleanupBadgeLabels({ leafMethods: ['blower'] })).toEqual([]);
    expect(leafCleanupSummary({ leafMethods: ['blower'] })).toBeNull();
  });

  it('a leaf cleanup lists the job, then its methods in canonical order', () => {
    const record = { job: 'leaf_cleanup', leafMethods: ['mulching_mower', 'sweeper'] };
    expect(leafCleanupBadgeLabels(record)).toEqual(['Leaf cleanup', 'Sweeper', 'Mulching mower']);
    expect(leafCleanupSummary(record)).toBe('Leaf cleanup - Sweeper, Mulching mower');
  });

  it('a leaf cleanup with no method is still labelled', () => {
    expect(leafCleanupBadgeLabels({ job: 'leaf_cleanup' })).toEqual(['Leaf cleanup']);
    expect(leafCleanupSummary({ job: 'leaf_cleanup', leafMethods: 'garbage' })).toBe(
      'Leaf cleanup',
    );
  });

  it('copy is ASCII only', () => {
    const s = leafCleanupSummary({
      job: 'leaf_cleanup',
      leafMethods: ['sweeper', 'blower', 'mulching_mower'],
    });
    expect(/[^\x00-\x7F]/.test(s ?? '')).toBe(false);
  });
});
