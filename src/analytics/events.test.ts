import { mowSavedEvent, mowSavedProperties, sanitize } from './events';

describe('mowSavedProperties', () => {
  it('reduces a full mow to counts and categories', () => {
    expect(
      mowSavedProperties({
        toolTypes: ['mow', 'trim', 'edge'],
        hocInches: 0.75,
        notes: 'Reel low, scalped the back corner by the fence',
        beforePhotoUri: 'file:///var/mobile/photos/before-abc.jpg',
      }),
    ).toEqual({ job: 'mow', has_photo: true, tool_count: 3, has_hoc: true, has_notes: true });
  });

  it('reads a bare record as a mow with nothing optional', () => {
    expect(mowSavedProperties({})).toEqual({
      job: 'mow',
      has_photo: false,
      tool_count: 0,
      has_hoc: false,
      has_notes: false,
    });
  });

  it('counts methods, not tools, for a leaf cleanup and never reports a height', () => {
    expect(
      mowSavedProperties({
        job: 'leaf_cleanup',
        leafMethods: ['blower', 'mulching_mower'],
        toolTypes: ['mow'],
        hocInches: 2,
        afterPhotoUri: 'file:///x.jpg',
      }),
    ).toEqual({
      job: 'leaf_cleanup',
      has_photo: true,
      tool_count: 2,
      has_hoc: false,
      has_notes: false,
    });
  });

  it('reads a malformed job as a mow and malformed fields as absent', () => {
    expect(
      mowSavedProperties({ job: 42, toolTypes: 'mow', notes: 7, beforePhotoUri: '' }),
    ).toEqual({ job: 'mow', has_photo: false, tool_count: 0, has_hoc: false, has_notes: false });
  });

  it('never returns a value taken verbatim from the record', () => {
    const notes = 'Applied prodiamine at 32.7767, -96.7970';
    const uri = 'file:///var/mobile/Containers/photos/after-123.jpg';
    const json = JSON.stringify(mowSavedEvent({ notes, afterPhotoUri: uri, hocInches: 1.25 }));
    expect(json).not.toContain('prodiamine');
    expect(json).not.toContain('32.7767');
    expect(json).not.toContain('after-123');
    expect(json).not.toContain('1.25');
  });
});

describe('sanitize', () => {
  it('passes the known keys of a known event', () => {
    expect(
      sanitize({
        name: 'mow_saved',
        properties: { job: 'mow', has_photo: true, tool_count: 2, has_hoc: false, has_notes: true },
      }),
    ).toEqual({ job: 'mow', has_photo: true, tool_count: 2, has_hoc: false, has_notes: true });
  });

  it('returns null for an event the app does not define', () => {
    expect(sanitize({ name: 'note_typed', properties: { text: 'hello' } })).toBeNull();
    expect(sanitize({ name: 'toString', properties: {} })).toBeNull();
  });

  it('drops keys that are not on the allowlist', () => {
    expect(
      sanitize({
        name: 'mow_saved',
        properties: { job: 'mow', notes: 'free text', lat: 32.7767, $set: { email: 'a@b.co' } },
      }),
    ).toEqual({ job: 'mow' });
  });

  it('drops string values that are not identifier-like', () => {
    const drop = (value: unknown) =>
      sanitize({ name: '$screen', properties: { $screen_name: value } });
    expect(drop('Mow detail for my lawn')).toEqual({});
    expect(drop('32.7767,-96.7970')).toEqual({});
    expect(drop('file:///photos/a.jpg')).toEqual({});
    expect(drop('a'.repeat(41))).toEqual({});
    expect(drop('')).toEqual({});
    expect(drop('MowDetail')).toEqual({ $screen_name: 'MowDetail' });
  });

  it('drops numbers that are not small whole counts', () => {
    const drop = (value: unknown) =>
      sanitize({ name: 'mow_saved', properties: { tool_count: value } });
    expect(drop(32.7767)).toEqual({});
    expect(drop(-1)).toEqual({});
    expect(drop(1733200000000)).toEqual({});
    expect(drop(NaN)).toEqual({});
    expect(drop(3)).toEqual({ tool_count: 3 });
  });

  it('drops objects, arrays, and null', () => {
    expect(
      sanitize({
        name: 'mow_saved',
        properties: { job: { a: 1 }, has_photo: ['x'], tool_count: null },
      }),
    ).toEqual({});
  });

  it('tolerates a missing properties object', () => {
    expect(sanitize({ name: 'Application Opened' })).toEqual({});
  });
});
