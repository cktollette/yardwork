import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Image } from 'react-native';
import LawnArt from '../lawn/LawnArt';
import MowShareCard from './MowShareCard';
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

function render(model: ShareCardModel): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<MowShareCard model={model} />);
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
