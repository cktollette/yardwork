import type React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import LawnAlbumCompareScreen from './LawnAlbumCompareScreen';
import LawnAlbumPhotoScreen, { viewerSubtitle } from './LawnAlbumPhotoScreen';
import LawnAlbumScreen from './LawnAlbumScreen';

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (fn: () => void) => useEffect(fn, []) };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
}));
const mockExists = jest.fn((_uri: string) => true);
jest.mock('../photos', () => ({ photoStore: { exists: (uri: string) => mockExists(uri) } }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { mowRepository } = require('../mow/asyncStorageRepositories');

const at = (y: number, m: number, d: number) => new Date(y, m, d, 9).getTime();
const SESSIONS = [
  { id: 'jul', startedAt: at(2026, 6, 19), afterPhotoUri: 'a-jul', beforePhotoUri: 'b-jul' },
  { id: 'leaf', job: 'leaf_cleanup', startedAt: at(2026, 6, 2), afterPhotoUri: 'a-leaf' },
  { id: 'pre', job: 'pre_emergent', startedAt: at(2026, 3, 20), afterPhotoUri: 'a-pre' },
  { id: 'apr', startedAt: at(2026, 3, 12), beforePhotoUri: 'b-apr' },
];

const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const strings = (t: ReactTestRenderer) =>
  t.root
    .findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string')
    .map((n) => n.props.children as string);

const mounted: ReactTestRenderer[] = [];
async function render(el: React.ReactElement) {
  let t!: ReactTestRenderer;
  await act(async () => {
    t = create(el);
  });
  mounted.push(t);
  await act(async () => {});
  return t;
}

afterEach(() => {
  for (const t of mounted.splice(0)) act(() => t.unmount());
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mowRepository.listMows.mockResolvedValue(SESSIONS);
});

describe('LawnAlbumScreen', () => {
  const renderAlbum = () =>
    render(<LawnAlbumScreen navigation={navigation as never} route={{} as never} />);
  const tiles = (t: ReactTestRenderer) =>
    t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'lawn-album-tile');

  it('month sections newest first, tiles labelled, a tag on leaf cleanup and pre-emergent only', async () => {
    const t = await renderAlbum();
    const s = strings(t);
    expect(s.indexOf('JULY 2026')).toBeLessThan(s.indexOf('APRIL 2026'));
    expect(tiles(t).map((n) => n.props.accessibilityLabel)).toEqual([
      'After photo, mow, Jul 19, 2026',
      'Before photo, mow, Jul 19, 2026',
      'After photo, leaf cleanup, Jul 2, 2026',
      'After photo, pre-emergent, Apr 20, 2026',
      'Before photo, mow, Apr 12, 2026',
    ]);
    expect(s.filter((x) => x === 'Leaves')).toHaveLength(1);
    expect(s.filter((x) => x === 'Pre-emergent')).toHaveLength(1);
  });

  it('a tile opens the viewer at that photo', async () => {
    const t = await renderAlbum();
    const pressable = t.root.findAll(
      (n) => n.props.accessibilityLabel === 'After photo, leaf cleanup, Jul 2, 2026' && n.props.onPress,
    )[0];
    await act(async () => pressable.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnAlbumPhoto', { uri: 'a-leaf' });
  });

  it('the Compare card shows the oldest and newest and opens Compare with them', async () => {
    const t = await renderAlbum();
    expect(strings(t)).toEqual(expect.arrayContaining(['FIRST AND LATEST', 'Apr 12, 2026']));
    const button = t.root.findAll((n) => n.props.label === 'Compare' && n.props.onPress)[0];
    await act(async () => button.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('LawnAlbumCompare', {
      olderUri: 'b-apr',
      newerUri: 'a-jul',
    });
  });

  it('with 1 photo: no Compare card', async () => {
    mowRepository.listMows.mockResolvedValue([SESSIONS[3]]);
    const t = await renderAlbum();
    expect(t.root.findAllByProps({ testID: 'lawn-album-compare-card' })).toHaveLength(0);
    expect(tiles(t)).toHaveLength(1);
  });

  it('no photos: the empty line; a failed read: ErrorState with Retry', async () => {
    mowRepository.listMows.mockResolvedValue([]);
    let t = await renderAlbum();
    expect(strings(t)).toContain('No photos yet. Add a Before or After photo when you save a mow.');
    mowRepository.listMows.mockRejectedValue(new Error('read failed'));
    t = await renderAlbum();
    expect(strings(t).join(' ')).toMatch(/Retry/);
  });
});

describe('LawnAlbumPhotoScreen (the viewer)', () => {
  const renderViewer = (uri: string) =>
    render(
      <LawnAlbumPhotoScreen
        navigation={navigation as never}
        route={{ params: { uri } } as never}
      />,
    );
  const pager = (t: ReactTestRenderer) =>
    t.root.findAll((n) => n.props.testID === 'album-viewer-pager' && n.props.initialScrollIndex !== undefined)[0];

  it('opens at the tapped photo, with its date and slot - job', async () => {
    const t = await renderViewer('a-leaf');
    expect(pager(t).props.initialScrollIndex).toBe(2);
    expect(strings(t)).toEqual(expect.arrayContaining(['Jul 2, 2026', 'After - Leaf cleanup']));
  });

  it('Open leaf cleanup closes the viewer and opens that session', async () => {
    const t = await renderViewer('a-leaf');
    const open = t.root.findAll(
      (n) => n.props.accessibilityRole === 'button' && n.props.onPress &&
        n.findAll((c) => c.props.children === 'Open leaf cleanup').length > 0,
    )[0];
    await act(async () => open.props.onPress());
    expect(navigation.goBack).toHaveBeenCalled();
    expect(navigation.navigate).toHaveBeenCalledWith('MowDetail', { mowId: 'leaf' });
  });

  it('a swipe updates the title; Close goes back', async () => {
    const t = await renderViewer('a-jul');
    await act(async () =>
      pager(t).props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 750 * 4 } } }),
    );
    // The test window is 750 wide; page 4 is the April Before.
    expect(strings(t)).toContain('Before - Mow');
    const close = t.root.findAll((n) => n.props.accessibilityLabel === 'Close photo' && n.props.onPress)[0];
    await act(async () => close.props.onPress());
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('a photo that fails to load is dropped and the next one shows', async () => {
    const t = await renderViewer('a-jul');
    const image = t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.source?.uri === 'a-jul',
    )[0];
    await act(async () => image.props.onError());
    expect(strings(t)).toContain('Before - Mow');
    expect(strings(t)).toContain('Jul 19, 2026');
  });

  it('a neighbour page that fails keeps the photo on screen and its title', async () => {
    const t = await renderViewer('a-leaf'); // index 2
    // The test renderer draws only the open page: build an earlier one from renderItem.
    const list = pager(t).props;
    const page = list.renderItem({ item: list.data[0], index: 0 });
    const neighbour = { props: page.props.children.props };
    await act(async () => neighbour.props.onError());
    expect(strings(t)).toContain('After - Leaf cleanup');
    expect(strings(t)).toContain('Jul 2, 2026');
  });

  it('a failed read keeps a visible close (ink over the light error state)', async () => {
    mowRepository.listMows.mockRejectedValue(new Error('read failed'));
    const t = await renderViewer('a-jul');
    const paths = t.root
      .findAll((n) => n.props.accessibilityLabel === 'Close photo' && n.props.onPress)[0]
      .findAll((n) => typeof n.props.stroke === 'string');
    expect(paths[0].props.stroke).toBe('#2D2A32');
    expect(strings(t).join(' ')).toMatch(/Retry/);
  });

  it('every photo gone: back to the album', async () => {
    mowRepository.listMows.mockResolvedValue([SESSIONS[3]]);
    const t = await renderViewer('b-apr');
    const image = t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.source?.uri === 'b-apr',
    )[0];
    await act(async () => image.props.onError());
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('Compare pairs this photo with the oldest, or the newest when this is the oldest', async () => {
    let t = await renderViewer('a-leaf');
    const press = async (tree: ReactTestRenderer) => {
      const c = tree.root.findAll((n) => n.props.testID === 'album-viewer-compare' && n.props.onPress)[0];
      await act(async () => c.props.onPress());
    };
    await press(t);
    expect(navigation.navigate).toHaveBeenLastCalledWith('LawnAlbumCompare', {
      olderUri: 'b-apr',
      newerUri: 'a-leaf',
    });
    t = await renderViewer('b-apr');
    await press(t);
    expect(navigation.navigate).toHaveBeenLastCalledWith('LawnAlbumCompare', {
      olderUri: 'b-apr',
      newerUri: 'a-jul',
    });
  });

  it('with 1 photo: no Compare button', async () => {
    mowRepository.listMows.mockResolvedValue([SESSIONS[3]]);
    const t = await renderViewer('b-apr');
    expect(t.root.findAll((n) => n.props.testID === 'album-viewer-compare')).toHaveLength(0);
  });

  it('viewerSubtitle reads slot - job', () => {
    expect(
      viewerSubtitle({ uri: 'u', sessionId: 's', slot: 'after', job: 'pre_emergent', takenAt: 0 }),
    ).toBe('After - Pre-emergent');
  });
});

describe('LawnAlbumCompareScreen', () => {
  const renderCompare = (olderUri = 'b-apr', newerUri = 'a-jul') =>
    render(
      <LawnAlbumCompareScreen
        navigation={navigation as never}
        route={{ params: { olderUri, newerUri } } as never}
      />,
    );
  const box = (t: ReactTestRenderer) =>
    t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'album-compare-box')[0];
  const clipWidth = (t: ReactTestRenderer) =>
    t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.testID === 'album-compare-newer-clip',
    )[0].props.style[1].width;

  it('older as the base, newer clipped at 50 percent, the gap, the tags with the year only if needed', async () => {
    const t = await renderCompare();
    expect(box(t).props.accessibilityValue).toEqual({ text: 'Newer photo shows 50 percent' });
    expect(clipWidth(t)).toBe(375); // half of the 750 test window
    expect(strings(t)).toEqual(expect.arrayContaining(['98 days apart', 'Jul 19', 'Apr 12']));
  });

  it('a drag moves the divider, clamped to the box', async () => {
    const t = await renderCompare();
    let stamp = 0;
    // PanResponder skips a move whose touch history has not advanced.
    const move = (pageX: number) =>
      act(async () => {
        stamp += 16;
        box(t).props.onResponderMove({
          nativeEvent: { pageX, touches: [] },
          touchHistory: { touchBank: [], mostRecentTimeStamp: stamp },
        });
      });
    await move(900);
    expect(box(t).props.accessibilityValue.text).toBe('Newer photo shows 100 percent');
    await move(-40);
    expect(box(t).props.accessibilityValue.text).toBe('Newer photo shows 0 percent');
  });

  it('accessibility increment and decrement move 10 percent', async () => {
    const t = await renderCompare();
    await act(async () => box(t).props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(box(t).props.accessibilityValue.text).toBe('Newer photo shows 60 percent');
    await act(async () => box(t).props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    await act(async () => box(t).props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(box(t).props.accessibilityValue.text).toBe('Newer photo shows 40 percent');
  });

  it('the picker: the other side is dimmed and does nothing; a pick re-sorts and closes', async () => {
    const t = await renderCompare();
    const older = t.root.findAll(
      (n) => n.props.testID === 'album-compare-pill-older' && n.props.onPress,
    )[0];
    await act(async () => older.props.onPress());
    const thumbs = () =>
      t.root.findAll((n) => n.props.testID === 'album-compare-thumb' && n.props.onPress);
    // Oldest first: b-apr, a-pre, a-leaf, b-jul, a-jul; a-jul is the other side.
    expect(thumbs().map((n) => n.props.accessibilityState.disabled)).toEqual([
      false, false, false, false, true,
    ]);
    // Pick the July Before for the base: it is older than a-jul, so it stays the base.
    await act(async () => thumbs()[3].props.onPress());
    expect(t.root.findAll((n) => n.props.testID === 'album-compare-strip')).toHaveLength(0);
    expect(strings(t)).toContain('Same day');
  });

  it('a photo gone while open closes Compare', async () => {
    const t = await renderCompare('gone-uri', 'a-jul');
    expect(t).toBeDefined();
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('a file deleted while open closes Compare', async () => {
    const t = await renderCompare();
    mockExists.mockImplementation((uri) => uri !== 'a-jul');
    const clip = t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.testID === 'album-compare-newer-clip',
    )[0];
    const img = clip.findAll((n) => typeof n.type === 'string' && n.props.source?.uri === 'a-jul')[0];
    await act(async () => img.props.onError());
    expect(navigation.goBack).toHaveBeenCalled();
    mockExists.mockImplementation(() => true);
  });

  it('tapping the filled pill again closes the strip; picking an older photo for the newer side swaps the base', async () => {
    const t = await renderCompare('a-leaf', 'a-jul');
    const pill = (side: string) =>
      t.root.findAll((n) => n.props.testID === `album-compare-pill-${side}` && n.props.onPress)[0];
    await act(async () => pill('newer').props.onPress());
    expect(t.root.findAll((n) => n.props.testID === 'album-compare-strip').length).toBeGreaterThan(0);
    await act(async () => pill('newer').props.onPress());
    expect(t.root.findAll((n) => n.props.testID === 'album-compare-strip')).toHaveLength(0);
    await act(async () => pill('newer').props.onPress());
    const thumbs = t.root.findAll((n) => n.props.testID === 'album-compare-thumb' && n.props.onPress);
    await act(async () => thumbs[0].props.onPress()); // b-apr, older than a-leaf
    // Now a-leaf is the newer side: Jul 2, and b-apr the base: Apr 12.
    expect(strings(t)).toEqual(expect.arrayContaining(['Jul 2', 'Apr 12', '81 days apart']));
  });

  it('a photo that fails to decode shows the line; the picker stays', async () => {
    const t = await renderCompare();
    const img = t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.testID === 'album-compare-older',
    )[0];
    await act(async () => img.props.onError());
    expect(strings(t)).toContain('Could not load this photo.');
    expect(box(t).props.accessibilityLabel).toBe('Could not load this photo.');
    expect(box(t).props.accessibilityRole).toBeUndefined();
    expect(t.root.findAll((n) => n.props.testID === 'album-compare-pill-newer').length).toBeGreaterThan(0);
  });
});
