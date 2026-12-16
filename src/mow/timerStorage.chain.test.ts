import AsyncStorage from '@react-native-async-storage/async-storage';
import { activeDurationSeconds, pause, start, type TimerState } from './mowSegments';
import {
  CURRENT_TIMER_VERSION,
  RUNNING_TIMER_KEY,
  loadTimerState,
  salvageDraft,
  salvageStagedPhoto,
  saveTimerState,
} from './timerStorage';

// In-memory AsyncStorage mock shipped with the async-storage package.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

const T0 = 1_700_000_000_000;

/**
 * Chain test for the timer blob (D-056 convention): every on-disk shape a real
 * device could still hold must load forward under the current loader. The oldest
 * such shape is v1 (a bare `startedAt` number string, shipped Jul 2026, pre-pause
 * PR #1); then the unversioned v2 object (#50); then the current `{ v, state }`
 * envelope. Seed each, load, assert an equivalent restored TimerState.
 */
describe('timer blob migration chain (oldest device shape -> current)', () => {
  it('v1 (pre-pause bare-number string) migrates to a running timer', async () => {
    // Exactly what the pre-pause build wrote: String(startedAt).
    await AsyncStorage.setItem(RUNNING_TIMER_KEY, String(T0));
    const restored = await loadTimerState();
    expect(restored).toEqual({ segments: [], runningSince: T0 });
    // Elapsed still derives from the timestamp, not a stored count.
    expect(activeDurationSeconds(restored as TimerState, T0 + 600_000)).toBe(600);
  });

  it('unversioned v2 (bare {segments, runningSince} object, #50) loads intact', async () => {
    const paused = pause(start(T0), T0 + 300_000); // 5 min active, then paused
    // The #50 build stored the bare state with no envelope.
    await AsyncStorage.setItem(RUNNING_TIMER_KEY, JSON.stringify(paused));
    const restored = await loadTimerState();
    expect(restored).toEqual(paused);
    expect(restored?.runningSince).toBeNull(); // still paused
    expect(activeDurationSeconds(restored as TimerState, T0 + 999_000)).toBe(300); // frozen
  });

  it('a v2 envelope (pre-D-113) loads with no Before you mow fields', async () => {
    const paused = pause(start(T0), T0 + 60_000);
    await AsyncStorage.setItem(RUNNING_TIMER_KEY, JSON.stringify({ v: 2, state: paused }));
    const restored = await loadTimerState();
    expect(restored).toEqual(paused);
    expect(restored).not.toHaveProperty('beforePhotoUri');
    expect(restored).not.toHaveProperty('hocInches');
    expect(restored).not.toHaveProperty('beforeSkipped');
  });

  it('v3 round-trips the Before you mow fields through Pause', async () => {
    const withBefore: TimerState = {
      ...start(T0),
      beforePhotoUri: 'file:///app/mow-photos/b.jpg',
      hocInches: 3.25,
      beforeSkipped: true,
    };
    const paused = pause(withBefore, T0 + 60_000);
    await saveTimerState(paused);
    const restored = await loadTimerState();
    expect(restored).toEqual(paused);
    expect(restored?.beforeSkipped).toBe(true);
    expect(restored?.hocInches).toBe(3.25);
  });

  it('a height of cut cleared on the card (null) survives a reload', async () => {
    await saveTimerState({ ...start(T0), hocInches: null });
    expect(await loadTimerState()).toEqual({ segments: [], runningSince: T0, hocInches: null });
  });

  it('a malformed Before you mow field is dropped, the timer is kept', async () => {
    const bad = {
      ...start(T0),
      beforePhotoUri: 'https://example.com/x.jpg',
      hocInches: 99,
      beforeSkipped: 'yes',
    };
    await AsyncStorage.setItem(RUNNING_TIMER_KEY, JSON.stringify({ v: 3, state: bad }));
    const restored = await loadTimerState();
    expect(restored).toEqual({ segments: [], runningSince: T0 });
  });

  it('an unrecoverable blob still yields its staged photo and height of cut', async () => {
    const raw = JSON.stringify({
      v: 3,
      state: {
        segments: 'garbage',
        runningSince: T0,
        beforePhotoUri: 'file:///app/mow-photos/b.jpg',
        hocInches: 3,
      },
    });
    expect(salvageDraft(raw)).toEqual({
      startedAt: T0,
      endedAt: T0,
      durationSeconds: 0,
      beforePhotoUri: 'file:///app/mow-photos/b.jpg',
      hocInches: 3,
    });
    expect(salvageStagedPhoto(raw)).toBe('file:///app/mow-photos/b.jpg');
    expect(salvageStagedPhoto('not json')).toBeUndefined();
  });

  it('current envelope round-trips (running and paused)', async () => {
    await saveTimerState(start(T0));
    expect(await loadTimerState()).toEqual({ segments: [], runningSince: T0 });

    const paused = pause(start(T0), T0 + 120_000);
    await saveTimerState(paused);
    expect(await loadTimerState()).toEqual(paused);

    // The write really is versioned (guards against silently dropping the envelope).
    const raw = await AsyncStorage.getItem(RUNNING_TIMER_KEY);
    expect(JSON.parse(raw as string).v).toBe(CURRENT_TIMER_VERSION);
  });

  it('a v3 envelope (pre-D-117) loads with no checklist, so the list is computed', async () => {
    const state = { ...start(T0), hocInches: 3 };
    await AsyncStorage.setItem(RUNNING_TIMER_KEY, JSON.stringify({ v: 3, state }));
    const restored = await loadTimerState();
    expect(restored).toEqual(state);
    expect(restored).not.toHaveProperty('checklist');
  });

  it('v4 round-trips the checklist through Pause, and finalize-salvage keeps checked ids', async () => {
    const checklist = [
      { id: 'raise_deck' as const, title: 'Raise to 3.5" for this cut', reason: 'r', hocTo: 3.5, checked: true, hocFrom: 3 },
      { id: 'sharpen_blade' as const, title: 'Sharpen the mower blade', reason: 'r', checked: false },
    ];
    const paused = pause({ ...start(T0), hocInches: 3.5, checklist }, T0 + 60_000);
    await saveTimerState(paused);
    const raw = await AsyncStorage.getItem(RUNNING_TIMER_KEY);
    expect(JSON.parse(raw as string).v).toBe(4);
    expect(await loadTimerState()).toEqual(paused);
    expect(salvageDraft(raw as string)).toEqual(
      expect.objectContaining({ checks: ['raise_deck'], hocInches: 3.5 }),
    );
  });

  it('a malformed checklist item is dropped and the rest kept; a non-list is dropped', async () => {
    const good = { id: 'wet_grass', title: 'Expect wet clippings', reason: 'r', checked: false };
    const state = {
      ...start(T0),
      checklist: [
        good,
        { id: 'fertilize', title: 'x', reason: 'r', checked: false },
        { id: 'change_oil', title: '', reason: 'r', checked: false },
        { id: 'heat_hoc', title: 't', reason: 'r', checked: 'yes' },
        { id: 'raise_deck', title: 't', reason: 'r', checked: false, hocTo: 9 },
        good,
      ],
    };
    await AsyncStorage.setItem(RUNNING_TIMER_KEY, JSON.stringify({ v: 4, state }));
    expect((await loadTimerState())?.checklist).toEqual([good]);

    await AsyncStorage.setItem(
      RUNNING_TIMER_KEY,
      JSON.stringify({ v: 4, state: { ...start(T0), checklist: 'oops' } }),
    );
    const restored = await loadTimerState();
    expect(restored).toEqual(start(T0));
  });
});

