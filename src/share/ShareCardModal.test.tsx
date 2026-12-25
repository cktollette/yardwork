import { Alert, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Button from '../components/Button';
import MowShareCard from './MowShareCard';
import ShareCardModal, { previewBox } from './ShareCardModal';
import type { ShareCardModel } from './shareCardModel';

jest.mock('./captureAndShare', () => ({ captureAndShare: jest.fn() }));
jest.mock('./formatStore', () => ({
  readShareFormat: jest.fn(),
  writeShareFormat: jest.fn(),
}));
// The real builder runs, so the event's contents are checked too.
jest.mock('../analytics', () => ({
  analytics: { track: jest.fn() },
  cardSharedEvent: jest.requireActual('../analytics/events').cardSharedEvent,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { captureAndShare } = require('./captureAndShare');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { readShareFormat, writeShareFormat } = require('./formatStore');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { analytics } = require('../analytics');

const MODEL: ShareCardModel = {
  kind: 'mow',
  sheetTitle: 'Share mow',
  dateLabel: 'Jul 22, 2026',
  eyebrow: 'MOW TIME',
  heroValue: '30:00',
  heroUnit: null,
  stats: [{ value: '72F', label: 'temp' }],
  footerLabel: 'Mower',
  artZones: [],
  backgroundPhotoUri: null,
};

function render(model: ShareCardModel, onClose = jest.fn()): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ShareCardModal model={model} onClose={onClose} />);
  });
  return tree;
}

/** Render and let the stored size read settle. */
async function renderSettled(model: ShareCardModel): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ShareCardModal model={model} onClose={jest.fn()} />);
  });
  return tree;
}

const pill = (tree: ReactTestRenderer, f: 'square' | 'story') =>
  tree.root.findByProps({ testID: `share-format-${f}` });
const cards = (tree: ReactTestRenderer) => tree.root.findAllByType(MowShareCard);

const button = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAllByType(Button).find((b) => b.props.label === label)!;

describe('ShareCardModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    readShareFormat.mockResolvedValue('square');
    writeShareFormat.mockResolvedValue(undefined);
  });

  it('is a sheet with a grabber, the job title, and the preview on the ground panel', () => {
    const tree = render(MODEL);
    const out = JSON.stringify(tree.toJSON());
    expect(out).toContain('Share mow');
    expect(tree.root.findAll((n) => n.props.testID === 'sheet-grabber')).not.toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === 'share-preview-panel')).not.toHaveLength(0);
    const leaf = render({ ...MODEL, sheetTitle: 'Share leaf cleanup' });
    expect(JSON.stringify(leaf.toJSON())).toContain('Share leaf cleanup');
  });

  it('Share hands off to captureAndShare; a shown or cancelled share sheet is not a failure', async () => {
    captureAndShare.mockResolvedValue(true);
    const onClose = jest.fn();
    const tree = render(MODEL, onClose);
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(captureAndShare).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('a failed capture or share says so and leaves the sheet open', async () => {
    captureAndShare.mockResolvedValue(false);
    const onClose = jest.fn();
    const tree = render(MODEL, onClose);
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(Alert.alert).toHaveBeenCalledWith('Could not share', 'Please try again.');
    expect(onClose).not.toHaveBeenCalled();
    // The button is usable again.
    expect(button(tree, 'Share').props.disabled).toBe(false);
    expect(button(tree, 'Share').props.label).toBe('Share');
  });

  it('Close invokes onClose without sharing', () => {
    const onClose = jest.fn();
    const tree = render(MODEL, onClose);
    act(() => {
      button(tree, 'Close').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(captureAndShare).not.toHaveBeenCalled();
  });

  it('shows Square and Story pills as a radio group, Square chosen on first use', async () => {
    const tree = await renderSettled(MODEL);
    const group = tree.root.findByProps({ testID: 'share-format-pills' });
    expect(group.props.accessibilityRole).toBe('radiogroup');
    expect(group.props.accessibilityLabel).toBe('Card size');
    expect(pill(tree, 'square').props.accessibilityRole).toBe('radio');
    expect(pill(tree, 'square').props.accessibilityState.selected).toBe(true);
    expect(pill(tree, 'story').props.accessibilityState.selected).toBe(false);
    for (const c of cards(tree)) expect(c.props.format).toBe('square');
  });

  it('opens on the stored size', async () => {
    readShareFormat.mockResolvedValue('story');
    const tree = await renderSettled(MODEL);
    expect(pill(tree, 'story').props.accessibilityState.selected).toBe(true);
    for (const c of cards(tree)) expect(c.props.format).toBe('story');
  });

  it('Story switches the preview and the capture target, and is remembered', async () => {
    const tree = await renderSettled(MODEL);
    const squareBox = tree.root.findByProps({ testID: 'share-preview-box' }).props.style;
    act(() => {
      pill(tree, 'story').props.onPress();
    });
    expect(writeShareFormat).toHaveBeenCalledWith('story');
    const both = cards(tree);
    expect(both).toHaveLength(2); // the preview and the off-screen capture target
    for (const c of both) expect(c.props.format).toBe('story');
    const storyBox = tree.root.findByProps({ testID: 'share-preview-box' }).props.style;
    expect(storyBox).not.toEqual(squareBox);

    captureAndShare.mockResolvedValue(true);
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(captureAndShare).toHaveBeenCalledWith(expect.anything(), 1920);
  });

  it('Square captures at 1080', async () => {
    captureAndShare.mockResolvedValue(true);
    const tree = await renderSettled(MODEL);
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(captureAndShare).toHaveBeenCalledWith(expect.anything(), 1080);
  });

  it('a tap before the stored read lands is not overridden by it', async () => {
    let resolve!: (f: string) => void;
    readShareFormat.mockReturnValue(new Promise((r) => (resolve = r)));
    const tree = render(MODEL);
    act(() => {
      pill(tree, 'story').props.onPress();
    });
    await act(async () => {
      resolve('square');
    });
    expect(pill(tree, 'story').props.accessibilityState.selected).toBe(true);
  });

  it('a stored read landing after Share does not resize the capture target', async () => {
    let resolve!: (f: string) => void;
    readShareFormat.mockReturnValue(new Promise((r) => (resolve = r)));
    let finish!: (v: boolean) => void;
    captureAndShare.mockReturnValue(new Promise((r) => (finish = r)));
    const tree = render(MODEL);
    act(() => {
      button(tree, 'Share').props.onPress();
    });
    await act(async () => {
      resolve('story');
    });
    for (const c of cards(tree)) expect(c.props.format).toBe('square');
    await act(async () => {
      finish(true);
    });
    expect(captureAndShare).toHaveBeenCalledWith(expect.anything(), 1080);
  });

  it('the chosen pill is filled primary with white text; the other is an outline pill', async () => {
    const tree = await renderSettled(MODEL);
    const style = (f: 'square' | 'story') => StyleSheet.flatten(pill(tree, f).props.style);
    const text = (f: 'square' | 'story') =>
      StyleSheet.flatten(pill(tree, f).findByType(Text).props.style);
    expect(style('square').backgroundColor).toBe(colors.primary);
    expect(text('square').color).toBe(colors.textOnColor);
    expect(style('story').borderColor).toBe(colors.outline);
    expect(style('story').backgroundColor).toBe('transparent');
    expect(text('story').color).toBe(colors.ink);
  });

  it('the pills are disabled while sharing', async () => {
    let finish!: (v: boolean) => void;
    captureAndShare.mockReturnValue(new Promise((r) => (finish = r)));
    const tree = await renderSettled(MODEL);
    act(() => {
      button(tree, 'Share').props.onPress();
    });
    expect(pill(tree, 'story').props.disabled).toBe(true);
    act(() => {
      pill(tree, 'story').props.onPress();
    });
    expect(writeShareFormat).not.toHaveBeenCalled();
    await act(async () => {
      finish(true);
    });
    expect(pill(tree, 'story').props.disabled).toBe(false);
  });

  it('a shown share sheet sends card_shared once with the size, kind, and photo', async () => {
    captureAndShare.mockResolvedValue(true);
    readShareFormat.mockResolvedValue('story');
    const tree = await renderSettled({ ...MODEL, backgroundPhotoUri: 'file:///after.jpg' });
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(analytics.track).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith({
      name: 'card_shared',
      properties: { format: 'story', kind: 'mow', photo: true },
    });
  });

  it('a failed share sends no card_shared', async () => {
    captureAndShare.mockResolvedValue(false);
    const tree = await renderSettled({ ...MODEL, kind: 'season_recap' });
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(analytics.track).not.toHaveBeenCalled();
  });
});

describe('previewBox', () => {
  it('square is the preview size; Story grows by a quarter, 9:16', () => {
    expect(previewBox('square', 310, 844)).toEqual({ width: 310, height: 310 });
    const story = previewBox('story', 310, 932);
    expect(story.height).toBeCloseTo(387.5);
    expect(story.width).toBeCloseTo((387.5 * 9) / 16);
  });

  it('on an iPhone SE the Story preview is capped at 45 percent of the window', () => {
    const se = previewBox('story', 279, 667);
    expect(se.height).toBeCloseTo(300.15);
    expect(se.width).toBeCloseTo((300.15 * 9) / 16);
  });
});
