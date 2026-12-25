import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Image } from 'react-native';
import LawnArt from '../lawn/LawnArt';
import { StyleSheet } from 'react-native';
import MowShareCard, {
  STORY_HEIGHT,
  STORY_SAFE_BOTTOM,
  STORY_SAFE_TOP,
  storyLayout,
} from './MowShareCard';
import Wordmark from './Wordmark';
import { buildShareCardModel, type ShareCardModel } from './shareCardModel';
import type { Mow, Zone } from '../mow/models';

const SQUARE = [
  [-96.8, 32.8],
  [-96.7999, 32.8],
  [-96.7999, 32.8001],
  [-96.8, 32.8001],
] as Zone['vertices'];

const MOW: ShareCardModel = {
  kind: 'mow',
  sheetTitle: 'Share mow',
  dateLabel: 'Nov 28, 2026',
  eyebrow: 'MOW TIME',
  heroValue: '42:18',
  heroUnit: null,
  stats: [
    { value: '6,200', label: 'sq ft' },
    { value: '147', label: 'sq ft/min' },
    { value: '58F', label: 'temp' },
  ],
  footerLabel: 'Mower, Trimmer, Edger',
  artZones: [{ id: 'z1', vertices: SQUARE }],
  backgroundPhotoUri: null,
};

function render(
  model: ShareCardModel,
  format: 'square' | 'story' = 'square',
): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<MowShareCard model={model} format={format} />);
  });
  return tree;
}

const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
const byTestId = (tree: ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');

describe('MowShareCard, no photo', () => {
  it('draws the gradient mark, date, art, hero, rule, three stats, tools, and URL', () => {
    const tree = render(MOW);
    const marks = tree.root.findAllByType(Wordmark);
    expect(marks).toHaveLength(1);
    expect(marks[0].props.variant).toBe('gradient');
    expect(marks[0].props.tagline).toBe(false);
    expect(marks[0].props.width).toBe(318);

    const out = json(tree);
    for (const s of ['Nov 28, 2026', 'MOW TIME', '42:18', '6,200', 'sq ft/min', '58F',
      'Mower, Trimmer, Edger', 'getklippa.com']) {
      expect(out).toContain(s);
    }
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(1);
    expect(byTestId(tree, 'share-card-stat')).toHaveLength(3);
    // Vertical rules sit between cells only.
    expect(byTestId(tree, 'share-card-stat-rule')).toHaveLength(2);
    expect(byTestId(tree, 'share-card-rule')).toHaveLength(1);
    expect(tree.root.findAllByType(Image)).toHaveLength(0);
  });

  it('no lawn drawn: no art slot, nothing stands in for it', () => {
    const tree = render({ ...MOW, artZones: [] });
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);
    expect(byTestId(tree, 'share-card-art')).toHaveLength(0);
  });

  it('fewer cells share the width; with no cells the rule goes too', () => {
    const one = render({ ...MOW, stats: [{ value: '58F', label: 'temp' }] });
    expect(byTestId(one, 'share-card-stat')).toHaveLength(1);
    expect(byTestId(one, 'share-card-stat-rule')).toHaveLength(0);

    const none = render({ ...MOW, stats: [] });
    expect(byTestId(none, 'share-card-stat')).toHaveLength(0);
    expect(byTestId(none, 'share-card-rule')).toHaveLength(0);
    expect(json(none)).toContain('getklippa.com');
  });

  it('a leaf cleanup with bags puts the count and unit in the hero', () => {
    const tree = render({ ...MOW, eyebrow: 'LEAVES BAGGED', heroValue: '4', heroUnit: 'bags' });
    const out = json(tree);
    expect(out).toContain('LEAVES BAGGED');
    expect(out).toContain('" bags"');
  });

  it('copy on the card is ASCII only, and there is no ring', () => {
    const out = json(render(MOW));
    expect(/[^\x00-\x7F]/.test(out)).toBe(false);
    expect(out).not.toContain('Tools');
    expect(out).not.toContain('Time');
  });
});

describe('MowShareCard, After photo', () => {
  const PHOTO: ShareCardModel = { ...MOW, backgroundPhotoUri: 'file:///after.jpg' };

  it('fills the card with the photo under the scrim, white mark in the column footer', () => {
    const tree = render(PHOTO);
    const img = tree.root.findByProps({ testID: 'share-card-photo' });
    expect(img.props.source).toEqual({ uri: 'file:///after.jpg' });
    expect(img.props.resizeMode).toBe('cover');
    expect(byTestId(tree, 'share-card-scrim')).toHaveLength(1);

    const marks = tree.root.findAllByType(Wordmark);
    expect(marks).toHaveLength(1);
    expect(marks[0].props.variant).toBe('white');
    expect(marks[0].props.width).toBe(269);
    // The wordmark is IN the in-flow column with the stats (the overlap fix):
    // never absolutely positioned against them.
    const column = tree.root.findByProps({ testID: 'share-card-column' });
    expect(column.findAllByType(Wordmark)).toHaveLength(1);
    expect(column.findAll((n) => n.props.testID === 'share-card-stats')).not.toHaveLength(0);
  });

  it('has no LawnArt, no tools line, and no vertical rules', () => {
    const tree = render(PHOTO);
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);
    expect(json(tree)).not.toContain('Mower, Trimmer, Edger');
    expect(byTestId(tree, 'share-card-stat-rule')).toHaveLength(0);
    expect(byTestId(tree, 'share-card-stat')).toHaveLength(3);
  });
});

describe('MowShareCard from the builder (D-100)', () => {
  it('a leaf cleanup with bags renders the bags, its methods, and no steps', () => {
    const mow = {
      id: 'm1',
      startedAt: Date.parse('2026-12-06T16:00:00Z'),
      endedAt: Date.parse('2026-12-06T17:00:00Z'),
      durationSeconds: 3600,
      job: 'leaf_cleanup',
      clippingBags: 4,
      leafMethods: ['blower'],
      activity: { steps: 5000, distanceMi: 2.1, source: 'healthkit' },
      zoneIds: ['z1'],
    } as unknown as Mow;
    const zones = [{ id: 'z1', areaSqFt: 6200, vertices: SQUARE }] as Zone[];
    const out = json(render(buildShareCardModel(mow, zones)));
    expect(out).toContain('LEAVES BAGGED');
    expect(out).toContain('"4"');
    expect(out).toContain('" bags"');
    expect(out).toContain('Blower');
    expect(out).toContain('2.10');
    expect(out).not.toContain('5,000');
    expect(out).not.toContain('steps');
  });
});

describe('MowShareCard, Story (D-123)', () => {
  // The longest copy the card carries: an hour-plus hero, three cells, a long tools line.
  const LONG: ShareCardModel = {
    ...MOW,
    heroValue: '1:02:18',
    footerLabel: 'Mower, Trimmer, Edger, Blower, Reel mower, Sprayer, Spreader',
  };
  const PHOTO: ShareCardModel = { ...LONG, backgroundPhotoUri: 'file:///after.jpg' };
  type Flat = Record<string, number | string | undefined>;
  const flat = (style: unknown): Flat => (StyleSheet.flatten(style as never) ?? {}) as Flat;

  it('is a 1080 x 1920 canvas with the column pinned so its bottom edge is at 1580', () => {
    for (const model of [LONG, PHOTO]) {
      const tree = render(model, 'story');
      const card = flat(tree.root.findByProps({ testID: 'share-card' }).props.style);
      expect(card.width).toBe(1080);
      expect(card.height).toBe(STORY_HEIGHT);
      const column = flat(tree.root.findByProps({ testID: 'share-card-column' }).props.style);
      expect(column.position).toBe('absolute');
      expect(STORY_HEIGHT - (column.bottom as number)).toBe(STORY_SAFE_BOTTOM);
    }
  });

  it('every text and the wordmark lie between y 250 and 1580, with and without a photo', () => {
    for (const model of [LONG, PHOTO, { ...LONG, stats: [] }, { ...PHOTO, stats: [] }]) {
      const layout = storyLayout(model);
      expect(layout.topRowTop).toBeGreaterThanOrEqual(STORY_SAFE_TOP);
      expect(layout.topRowTop + layout.topRowHeight).toBeLessThan(layout.columnTop);
      expect(layout.columnTop).toBeGreaterThanOrEqual(STORY_SAFE_TOP);
      expect(layout.columnTop + layout.columnHeight).toBe(STORY_SAFE_BOTTOM);

      const tree = render(model, 'story');
      // The date is the only text outside the column, in the top row.
      const date = tree.root.findByProps({ testID: 'share-card-date' });
      const column = tree.root.findByProps({ testID: 'share-card-column' });
      const texts = tree.root.findAll((n) => (n.type as unknown) === 'Text');
      expect(texts.length).toBeGreaterThanOrEqual(4);
      for (const t of texts) {
        const inColumn = column.findAll((n) => n === t).length > 0;
        expect(inColumn || t === date || date.findAll((n) => n === t).length > 0).toBe(true);
      }
      const marks = tree.root.findAllByType(Wordmark);
      expect(marks).toHaveLength(1);
      if (model.backgroundPhotoUri === null) {
        const row = tree.root.findByProps({ testID: 'share-card-top-row' });
        expect(row.findAllByType(Wordmark)).toHaveLength(1);
        expect(flat(row.props.style).top).toBe(260);
      } else {
        expect(column.findAllByType(Wordmark)).toHaveLength(1);
        expect(flat(date.props.style).top).toBe(260);
      }
    }
  });

  it('the column height is built from explicit line heights, so the pin is exact', () => {
    const tree = render(LONG, 'story');
    const column = tree.root.findByProps({ testID: 'share-card-column' });
    const [eyebrow, hero] = column
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => flat(n.props.style).lineHeight);
    expect(eyebrow).toBe(36);
    expect(hero).toBe(180);
    // eyebrow 36 + hero 180 + 30 + rule 2 + 30 + stats 109 + 30 + footer 40
    expect(storyLayout(LONG).columnHeight).toBe(457);
    expect(storyLayout({ ...LONG, stats: [] }).columnHeight).toBe(286);
    // photo: 36 + 180 + 28 + 2 + 28 + (72 + 36) + 28 + 60
    expect(storyLayout(PHOTO).columnHeight).toBe(470);
    const photo = render(PHOTO, 'story');
    const value = photo.root.findAll((n) => (n.type as unknown) === 'Text' && n.props.children === '6,200')[0];
    expect(flat(value.props.style).lineHeight).toBe(72);
    const label = photo.root.findAll(
      (n) => (n.type as unknown) === 'Text' && n.props.children === 'sq ft/min',
    )[0];
    expect(flat(label.props.style).lineHeight).toBe(36);
    // The plain card's stat row and footer row have fixed heights (109, 40).
    const plainFooter = tree.root.findByProps({ testID: 'share-card-footer-label' }).parent!;
    expect(flat(plainFooter.props.style).height).toBe(40);
    expect(flat(tree.root.findByProps({ testID: 'share-card-stats' }).props.style).height).toBe(
      109,
    );
  });

  it('the art fills the space between the top row and the column, 60 clear of each', () => {
    const layout = storyLayout(LONG);
    const art = layout.art!;
    expect(art.top).toBeGreaterThanOrEqual(layout.topRowTop + layout.topRowHeight + 60);
    expect(art.top + art.height).toBeLessThanOrEqual(layout.columnTop - 60);
    expect(art.height).toBeLessThanOrEqual(760);
    const tree = render(LONG, 'story');
    const slot = flat(tree.root.findByProps({ testID: 'share-card-art' }).props.style);
    expect(slot.top).toBe(art.top);
    expect(slot.height).toBe(art.height);
    expect(slot.width).toBe(920);
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(1);
  });

  it('no lawn drawn: no art and nothing in its place; the column stays at the bottom', () => {
    const model = { ...LONG, artZones: [] };
    expect(storyLayout(model).art).toBeNull();
    const tree = render(model, 'story');
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);
    expect(byTestId(tree, 'share-card-art')).toHaveLength(0);
    const column = flat(tree.root.findByProps({ testID: 'share-card-column' }).props.style);
    expect(STORY_HEIGHT - (column.bottom as number)).toBe(STORY_SAFE_BOTTOM);
  });

  it('the photo Story fills the canvas with the photo and has no art or tools line', () => {
    const tree = render(PHOTO, 'story');
    const img = tree.root.findByProps({ testID: 'share-card-photo' });
    expect(img.props.resizeMode).toBe('cover');
    expect(byTestId(tree, 'share-card-scrim')).toHaveLength(1);
    expect(tree.root.findAllByType(LawnArt)).toHaveLength(0);
    expect(json(tree)).not.toContain('Reel mower');
    expect(storyLayout(PHOTO).art).toBeNull();
  });

  it('a leaf cleanup and the Season Recap render in Story with the same fields', () => {
    const leaf = render(
      { ...MOW, kind: 'leaf_cleanup', eyebrow: 'LEAVES BAGGED', heroValue: '4', heroUnit: 'bags' },
      'story',
    );
    expect(json(leaf)).toContain('LEAVES BAGGED');
    expect(json(leaf)).toContain('" bags"');
    const recap = render(
      {
        ...MOW,
        kind: 'season_recap',
        sheetTitle: 'Share your season',
        dateLabel: '2026 SEASON',
        eyebrow: 'MOWS IN 2026',
        heroValue: '31',
        heroUnit: 'mows',
      },
      'story',
    );
    const out = json(recap);
    for (const s of ['2026 SEASON', 'MOWS IN 2026', '31', 'getklippa.com']) expect(out).toContain(s);
    expect(/[^\x00-\x7F]/.test(out)).toBe(false);
  });

  it('the square card is unchanged by the Story: 1080 tall, no absolute column', () => {
    const tree = render(MOW);
    expect(flat(tree.root.findByProps({ testID: 'share-card' }).props.style).height).toBe(1080);
    expect(byTestId(tree, 'share-card-column')).toHaveLength(0);
  });
});
