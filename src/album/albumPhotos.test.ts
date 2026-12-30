import {
  albumPhotos,
  comparePair,
  compareOrder,
  daysApart,
  firstAndLatest,
  jobTag,
  monthSections,
  photoLabel,
} from './albumPhotos';

const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).getTime();
const all = () => true;

describe('albumPhotos', () => {
  it('both slots, After before Before within a session, newest first', () => {
    const photos = albumPhotos(
      [
        { id: 'old', startedAt: at(2026, 3, 12), beforePhotoUri: 'b-old' },
        { id: 'new', startedAt: at(2026, 6, 19), beforePhotoUri: 'b-new', afterPhotoUri: 'a-new' },
      ],
      all,
    );
    expect(photos.map((p) => p.uri)).toEqual(['a-new', 'b-new', 'b-old']);
    expect(photos[0]).toEqual({
      uri: 'a-new',
      sessionId: 'new',
      slot: 'after',
      job: 'mow',
      takenAt: at(2026, 6, 19),
    });
  });

  it('leaf cleanup and pre-emergent come with their job', () => {
    const photos = albumPhotos(
      [
        { id: 'l', job: 'leaf_cleanup', startedAt: 2, afterPhotoUri: 'leaf' },
        { id: 'p', job: 'pre_emergent', startedAt: 1, afterPhotoUri: 'pre' },
      ],
      all,
    );
    expect(photos.map((p) => p.job)).toEqual(['leaf_cleanup', 'pre_emergent']);
  });

  it('drops a missing file and an empty uri; no photos gives an empty list', () => {
    expect(
      albumPhotos(
        [{ id: 'a', startedAt: 1, beforePhotoUri: 'gone', afterPhotoUri: '' }],
        (u) => u !== 'gone',
      ),
    ).toEqual([]);
    expect(albumPhotos([{ id: 'a', startedAt: 1 }], all)).toEqual([]);
  });
});

describe('firstAndLatest and the pairs', () => {
  const photos = albumPhotos(
    [3, 2, 1].map((i) => ({ id: `m${i}`, startedAt: at(2026, 5, i), afterPhotoUri: `u${i}` })),
    all,
  );

  it('null with 1 photo; oldest and newest with 2 or more', () => {
    expect(firstAndLatest(photos.slice(0, 1))).toBeNull();
    expect(firstAndLatest(photos.slice(0, 2))).toEqual({ first: photos[1], latest: photos[0] });
    expect(firstAndLatest(photos)).toEqual({ first: photos[2], latest: photos[0] });
  });

  it('the viewer pair: this photo with the oldest, or the newest when this is the oldest', () => {
    expect(comparePair(photos, 0)).toEqual([photos[2], photos[0]]);
    expect(comparePair(photos, 1)).toEqual([photos[2], photos[1]]);
    expect(comparePair(photos, 2)).toEqual([photos[2], photos[0]]);
    expect(comparePair(photos.slice(0, 1), 0)).toBeNull();
  });

  it('compareOrder puts the older first; one session puts Before under After', () => {
    expect(compareOrder(photos[0], photos[2])).toEqual([photos[2], photos[0]]);
    const [after, before] = albumPhotos(
      [{ id: 's', startedAt: 1, beforePhotoUri: 'b', afterPhotoUri: 'a' }],
      all,
    );
    expect(compareOrder(after, before)).toEqual([before, after]);
  });
});

describe('daysApart', () => {
  it('same day, 1 day, many days', () => {
    expect(daysApart(at(2026, 5, 1, 8), at(2026, 5, 1, 20))).toBe('Same day');
    expect(daysApart(at(2026, 5, 1, 23), at(2026, 5, 2, 1))).toBe('1 day apart');
    expect(daysApart(at(2026, 3, 24), at(2026, 6, 19))).toBe('86 days apart');
  });

  it('counts calendar days across a DST change (local time)', () => {
    // US DST starts 2026-03-08: Mar 7 to Mar 9 is 2 days, not 1.96.
    expect(daysApart(at(2026, 2, 7, 0), at(2026, 2, 9, 0))).toBe('2 days apart');
    expect(daysApart(at(2026, 10, 1, 0), at(2026, 10, 2, 0))).toBe('1 day apart');
  });
});

describe('grid helpers', () => {
  it('month sections in order, rows of 3 with the album index of their first photo', () => {
    const photos = albumPhotos(
      [
        ...[1, 2, 3, 4].map((d) => ({ id: `j${d}`, startedAt: at(2026, 6, d), afterPhotoUri: `j${d}` })),
        { id: 'a', startedAt: at(2026, 3, 12), afterPhotoUri: 'a' },
      ],
      all,
    );
    const sections = monthSections(photos);
    expect(sections.map((s) => new Date(s.monthStart).getMonth())).toEqual([6, 3]);
    expect(sections[0].data.map((r) => r.photos.length)).toEqual([3, 1]);
    expect(sections[0].data[1].start).toBe(3);
    expect(sections[1].data[0].start).toBe(4);
  });

  it('tags and labels', () => {
    expect(jobTag('mow')).toBeNull();
    expect(jobTag('leaf_cleanup')).toBe('Leaves');
    expect(jobTag('pre_emergent')).toBe('Pre-emergent');
    const [p] = albumPhotos(
      [{ id: 'l', job: 'leaf_cleanup', startedAt: 1, beforePhotoUri: 'x' }],
      all,
    );
    expect(photoLabel(p, 'Jun 14, 2026')).toBe('Before photo, leaf cleanup, Jun 14, 2026');
  });
});
