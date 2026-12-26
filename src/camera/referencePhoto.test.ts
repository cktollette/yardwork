import { chooseReferencePhoto, type ReferenceSession } from './referencePhoto';

const all = () => true;
const NOW = Date.parse('2026-12-25T12:00:00Z');
const day = (n: number) => NOW - n * 86_400_000;

const SESSIONS: ReferenceSession[] = [
  { id: 'old', startedAt: day(20), beforePhotoUri: 'old-b', afterPhotoUri: 'old-a' },
  { id: 'mid', startedAt: day(10), beforePhotoUri: 'mid-b' },
  { id: 'new', startedAt: day(2), beforePhotoUri: 'new-b', afterPhotoUri: 'new-a' },
];

describe('chooseReferencePhoto (D-124)', () => {
  it('an After shot takes this mow\'s Before when it has one', () => {
    expect(chooseReferencePhoto(SESSIONS, 'after', { before: 'this-b' }, all, NOW)).toEqual({
      uri: 'this-b',
      source: 'before',
    });
  });

  it('a Before shot never uses this mow\'s own Before', () => {
    expect(chooseReferencePhoto(SESSIONS, 'before', { before: 'this-b' }, all, NOW)).toEqual({
      uri: 'new-a',
      source: 'last',
    });
  });

  it('otherwise the newest earlier photo, After before Before within a session', () => {
    expect(chooseReferencePhoto(SESSIONS, 'after', {}, all, NOW)?.uri).toBe('new-a');
    expect(chooseReferencePhoto(SESSIONS, 'before', {}, all, NOW)?.uri).toBe('new-a');
  });

  it('a session with only a Before gives its Before', () => {
    const only = SESSIONS.filter((s) => s.id !== 'new');
    expect(chooseReferencePhoto(only, 'before', {}, all, NOW)?.uri).toBe('mid-b');
  });

  it('every job counts: a leaf cleanup or pre-emergent photo is the same lawn', () => {
    const jobs = [
      ...SESSIONS,
      { id: 'leaf', startedAt: day(1), afterPhotoUri: 'leaf-a', job: 'leaf_cleanup' },
    ] as ReferenceSession[];
    expect(chooseReferencePhoto(jobs, 'before', {}, all, NOW)?.uri).toBe('leaf-a');
  });

  it('when editing a mow, only sessions that started before it count, never itself', () => {
    expect(
      chooseReferencePhoto(SESSIONS, 'before', { sessionId: 'mid', startedAt: day(10) }, all, NOW)
        ?.uri,
    ).toBe('old-a');
    expect(
      chooseReferencePhoto(SESSIONS, 'after', { sessionId: 'old', startedAt: day(20) }, all, NOW),
    ).toBeNull();
  });

  it('a missing file is skipped and the next one is tried', () => {
    const exists = (uri: string) => !['this-b', 'new-a', 'new-b'].includes(uri);
    expect(chooseReferencePhoto(SESSIONS, 'after', { before: 'this-b' }, exists, NOW)).toEqual({
      uri: 'mid-b',
      source: 'last',
    });
  });

  it('no stored photo anywhere gives null', () => {
    expect(chooseReferencePhoto([], 'before', {}, all, NOW)).toBeNull();
    expect(
      chooseReferencePhoto(
        [{ id: 'x', startedAt: day(1), afterPhotoUri: '' }],
        'after',
        {},
        all,
        NOW,
      ),
    ).toBeNull();
    expect(chooseReferencePhoto(SESSIONS, 'after', {}, () => false, NOW)).toBeNull();
  });
});
