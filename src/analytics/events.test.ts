import { cardSharedEvent, mowSavedEvent, mowSavedProperties, sanitize } from './events';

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

  it('reads a non-finite height and a whitespace-only note as absent, and caps the count', () => {
    expect(
      mowSavedProperties({
        hocInches: NaN,
        notes: '   ',
        toolTypes: Array.from({ length: 50 }, () => 'mow'),
      }),
    ).toEqual({ job: 'mow', has_photo: false, tool_count: 20, has_hoc: false, has_notes: false });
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

  it('drops a screen name that is not identifier-like', () => {
    const drop = (value: unknown) =>
      sanitize({ name: '$screen', properties: { $screen_name: value } });
    expect(drop('Mow detail for my lawn')).toEqual({});
    expect(drop('32.7767,-96.7970')).toEqual({});
    expect(drop('file:///photos/a.jpg')).toEqual({});
    expect(drop('a'.repeat(41))).toEqual({});
    expect(drop('')).toEqual({});
    expect(drop(7)).toEqual({});
    expect(drop('MowDetail')).toEqual({ $screen_name: 'MowDetail' });
  });

  it('checks each key against its own type, not just any safe-looking value', () => {
    expect(
      sanitize({
        name: 'mow_saved',
        properties: {
          job: 'scalped',
          has_notes: 'Hendersons',
          has_photo: 1000,
          has_hoc: 0,
          tool_count: 75,
        },
      }),
    ).toEqual({});
    expect(
      sanitize({ name: 'Application Opened', properties: { from_background: 'yes' } }),
    ).toEqual({});
  });

  it('drops a count that is not a small whole number', () => {
    const drop = (value: unknown) =>
      sanitize({ name: 'mow_saved', properties: { tool_count: value } });
    expect(drop(32.7767)).toEqual({});
    expect(drop(-1)).toEqual({});
    expect(drop(21)).toEqual({});
    expect(drop(1733200000000)).toEqual({});
    expect(drop(NaN)).toEqual({});
    expect(drop('3')).toEqual({});
    expect(drop(3)).toEqual({ tool_count: 3 });
  });

  it('returns null when the event name is not a string', () => {
    expect(sanitize({ name: ['mow_saved'], properties: {} })).toBeNull();
    expect(sanitize({ name: undefined })).toBeNull();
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

describe('cardSharedEvent (D-123)', () => {
  it('sends the size, the kind, and whether a photo was used, nothing else', () => {
    const photo = { kind: 'mow' as const, backgroundPhotoUri: 'file:///after.jpg' };
    expect(cardSharedEvent('story', photo)).toEqual({
      name: 'card_shared',
      properties: { format: 'story', kind: 'mow', photo: true },
    });
    expect(
      cardSharedEvent('square', { kind: 'season_recap', backgroundPhotoUri: null }).properties,
    ).toEqual({ format: 'square', kind: 'season_recap', photo: false });
  });

  it('sanitize keeps the three categories and drops anything else', () => {
    expect(
      sanitize({
        name: 'card_shared',
        properties: { format: 'story', kind: 'leaf_cleanup', photo: false, heroValue: '42:18' },
      }),
    ).toEqual({ format: 'story', kind: 'leaf_cleanup', photo: false });
    expect(
      sanitize({ name: 'card_shared', properties: { format: 'wide', kind: 'tasks', photo: 'yes' } }),
    ).toEqual({});
  });
});

describe('first-run events (D-129)', () => {
  it('first_run_finished keeps the goal category and four flags, nothing else', () => {
    expect(
      sanitize({
        name: 'first_run_finished',
        properties: {
          goal: 'weeds',
          zone_set: true,
          grass_set: true,
          traced: false,
          logged_past_mow: true,
          zone: '8a',
          grassType: 'Bermuda',
        },
      }),
    ).toEqual({
      goal: 'weeds',
      zone_set: true,
      grass_set: true,
      traced: false,
      logged_past_mow: true,
    });
    expect(
      sanitize({ name: 'first_run_finished', properties: { goal: 'mulch', zone_set: 'yes' } }),
    ).toEqual({});
  });

  it('lawn_traced keeps only where it started: no size, count, or place', () => {
    expect(
      sanitize({
        name: 'lawn_traced',
        properties: { from: 'lawn_tab', areaSqFt: 6200, zones: 2, lat: 32.9 },
      }),
    ).toEqual({ from: 'lawn_tab' });
    expect(sanitize({ name: 'lawn_traced', properties: { from: 'home' } })).toEqual({});
  });
});
