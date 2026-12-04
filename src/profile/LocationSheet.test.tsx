import { Alert, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { propertyRepository } from '../mow/asyncStorageRepositories';
import type { Property } from '../mow/models';
import { colors } from '../theme';
import LocationSheet, { LOCATION_SHEET_SUB, zoneScrollOffset } from './LocationSheet';
import { resolveCountryName } from './location';
import { formatProfileLocationLine, profileDisplayName } from './profileHeader';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

async function renderSheet(property: Property, onSaved = jest.fn(), onClose = jest.fn()) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<LocationSheet property={property} onSaved={onSaved} onClose={onClose} />);
  });
  return { tree, onSaved, onClose };
}
const setText = (t: ReactTestRenderer, label: string, text: string) =>
  act(() => t.root.findAllByProps({ accessibilityLabel: label })[0].props.onChangeText(text));
// A chip carries its label on the Chip element and on its Pressable: take the first.
const press = (t: ReactTestRenderer, label: string) =>
  act(() => t.root.findAllByProps({ accessibilityLabel: label })[0].props.onPress());
const pressButton = (t: ReactTestRenderer, label: string) =>
  act(() =>
    t.root.findAllByProps({ label }).find((n) => typeof n.props.onPress === 'function')!.props.onPress(),
  );
const json = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());
const has = (t: ReactTestRenderer, label: string) =>
  t.root.findAllByProps({ accessibilityLabel: label }).length > 0;

function pickCountry(t: ReactTestRenderer, name: string) {
  press(t, 'Select country');
  setText(t, 'Search countries', name);
  press(t, name); // row accessibilityLabel is the country name
}
function pickState(t: ReactTestRenderer, rowLabel: string, search: string) {
  press(t, 'Select state');
  setText(t, 'Search states', search);
  press(t, rowLabel); // row accessibilityLabel is "TX - Texas"
}
function headerLine(p: Property): string {
  return formatProfileLocationLine({
    city: p.locationCity,
    region: p.locationRegion,
    countryName: resolveCountryName(p.locationCountry),
    zone: p.hardinessZone,
    grassTypes: p.zones.map((z) => z.grassType),
  });
}

it('field order is Country -> State/Region -> City, and country defaults to US on empty', async () => {
  const property = await propertyRepository.getOrCreateDefault();
  const { tree } = await renderSheet(property);
  const shown = json(tree);
  expect(shown.indexOf('"Country"')).toBeLessThan(shown.indexOf('"Select state"'));
  expect(shown.indexOf('"Select state"')).toBeLessThan(shown.indexOf('"City"'));
  // US default: country pre-filled, region is the state picker (not free text).
  expect(shown).toContain('United States');
  expect(has(tree, 'Select state')).toBe(true);
  expect(has(tree, 'Region')).toBe(false);
});

it('under US, the region is a state picker that stores the code (never free text)', async () => {
  const property = await propertyRepository.getOrCreateDefault();
  const { tree } = await renderSheet(property); // US default

  pickState(tree, 'TX - Texas', 'Texas');
  setText(tree, 'City', 'Dallas');
  await act(async () => pressButton(tree, 'Save'));

  const saved = (await propertyRepository.getById(property.id))!;
  expect(saved).toMatchObject({ locationCountry: 'US', locationRegion: 'TX', locationCity: 'Dallas' });
  expect(headerLine(saved)).toBe('Dallas, TX'); // header shows the code
});

it('under a non-US country, the region is free text and persists as typed', async () => {
  const property = await propertyRepository.getOrCreateDefault();
  const { tree } = await renderSheet(property);

  pickCountry(tree, 'Germany'); // changes country -> region becomes free text
  expect(has(tree, 'Region')).toBe(true);
  expect(has(tree, 'Select state')).toBe(false);
  setText(tree, 'Region', 'Bayern');
  setText(tree, 'City', 'Munich');
  await act(async () => pressButton(tree, 'Save'));

  const saved = (await propertyRepository.getById(property.id))!;
  expect(saved).toMatchObject({ locationCountry: 'DE', locationRegion: 'Bayern', locationCity: 'Munich' });
});

it('changing the country clears the region (both directions) but keeps the city', async () => {
  const property = await propertyRepository.getOrCreateDefault();
  const { tree } = await renderSheet(property); // US default

  setText(tree, 'City', 'Dallas');
  pickState(tree, 'TX - Texas', 'Texas');
  // US -> other: region cleared, city kept.
  pickCountry(tree, 'Germany');
  expect(has(tree, 'Region')).toBe(true);
  setText(tree, 'Region', 'Bayern');
  // other -> US: region cleared again (state picker back to "Select state").
  pickCountry(tree, 'United States');
  await act(async () => pressButton(tree, 'Save'));

  const saved = (await propertyRepository.getById(property.id))!;
  expect(saved.locationCountry).toBe('US');
  expect(saved.locationRegion).toBeUndefined(); // cleared by the country switch
  expect(saved.locationCity).toBe('Dallas'); // preserved throughout
});

it('Cancel writes nothing', async () => {
  const property = await propertyRepository.getOrCreateDefault();
  const { tree } = await renderSheet(property);
  setText(tree, 'City', 'Dallas');
  await act(async () => pressButton(tree, 'Cancel'));
  const after = await propertyRepository.getById(property.id);
  expect(after?.locationCity).toBeUndefined();
});

it('clearing everything leaves fields undefined and the header shows the fallback name', async () => {
  const property = await propertyRepository.getOrCreateDefault();

  const first = await renderSheet(property);
  pickState(first.tree, 'TX - Texas', 'Texas');
  setText(first.tree, 'City', 'Dallas');
  await act(async () => pressButton(first.tree, 'Save'));
  const filled = (await propertyRepository.getById(property.id))!;
  expect(headerLine(filled)).toBe('Dallas, TX');

  const second = await renderSheet(filled);
  setText(second.tree, 'City', '   ');
  press(second.tree, 'Clear state');
  press(second.tree, 'Clear country'); // country cleared -> also clears region
  await act(async () => pressButton(second.tree, 'Save'));

  const cleared = (await propertyRepository.getById(property.id))!;
  expect(cleared.locationCity).toBeUndefined();
  expect(cleared.locationRegion).toBeUndefined();
  expect(cleared.locationCountry).toBeUndefined();
  expect(headerLine(cleared)).toBe('');
  expect(profileDisplayName(cleared)).toBe('My Lawn');
});

it('surfaces a save failure via Alert and keeps the sheet open (never silent)', async () => {
  const property = await propertyRepository.getOrCreateDefault();
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const updateSpy = jest
    .spyOn(propertyRepository, 'updateLocation')
    .mockRejectedValueOnce(new Error('disk full'));

  const { tree, onSaved, onClose } = await renderSheet(property);
  setText(tree, 'City', 'Dallas');
  await act(async () => pressButton(tree, 'Save'));

  // The failure is surfaced, not swallowed.
  expect(alertSpy).toHaveBeenCalledWith("Couldn't save location", 'Please try again.');
  // Sheet stays open; no success side effects fired.
  expect(onSaved).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(has(tree, 'City')).toBe(true);
  // And it is interactive again (not stuck on "Saving...").
  expect(json(tree)).not.toContain('Saving');

  updateSpy.mockRestore();
  alertSpy.mockRestore();
});

describe('the sheet as drawn (redesign, frame 60:510)', () => {
  const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

  it('is the shared Sheet: grabber, title, the never-tracked line, top radius 24', async () => {
    const property = await propertyRepository.getOrCreateDefault();
    const { tree } = await renderSheet(property);
    const shown = json(tree);
    expect(shown).toContain('Location');
    expect(shown).toContain(LOCATION_SHEET_SUB);
    expect(LOCATION_SHEET_SUB).toBe('Shown on your profile. Never tracked.');
    const grabber = flat(tree.root.findByProps({ testID: 'sheet-grabber' }).props.style);
    expect(grabber).toMatchObject({ width: 36, height: 5, backgroundColor: colors.track });
    const sheet = flat(
      tree.root.findAll((n) => n.props.accessibilityViewIsModal === true)[0].props.style,
    );
    expect(sheet).toMatchObject({
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
    });
  });

  it('pads the bottom by the sheet padding plus the home-indicator inset', async () => {
    const property = await propertyRepository.getOrCreateDefault();
    const { tree } = await renderSheet(property);
    const content = flat(
      tree.root.findAll((n) => n.props.accessibilityViewIsModal === true)[0].props
        .contentContainerStyle,
    );
    expect(content.paddingBottom).toBe(24 + 34);
    expect(content.paddingHorizontal).toBe(24);
  });

  it('fields are filled wells with no border', async () => {
    const property = await propertyRepository.getOrCreateDefault();
    const { tree } = await renderSheet(property);
    const city = flat(tree.root.findAllByProps({ accessibilityLabel: 'City' })[0].props.style);
    expect(city.backgroundColor).toBe(colors.background);
    expect(city.borderWidth).toBeUndefined();
  });

  it('hardiness zones sit on one line in a sideways scroller, and a tap selects', async () => {
    const property = await propertyRepository.getOrCreateDefault();
    const { tree } = await renderSheet(property);
    const scroller = tree.root.findAllByProps({ testID: 'zone-scroll' })[0];
    expect(scroller.props.horizontal).toBe(true);
    press(tree, 'Zone 8a');
    const chip = tree.root
      .findAllByProps({ accessibilityLabel: 'Zone 8a' })
      .find((n) => typeof n.props.style === 'function')!;
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    expect(flat(chip.props.style({ pressed: false })).backgroundColor).toBe(colors.primary);
  });

  it('tapping the chosen zone clears it (the field is optional)', async () => {
    const property = await propertyRepository.getOrCreateDefault();
    const { tree } = await renderSheet(property);
    const chosen = () =>
      tree.root
        .findAllByProps({ accessibilityLabel: 'Zone 8a' })
        .find((n) => typeof n.props.style === 'function')!.props.accessibilityState.selected;
    press(tree, 'Zone 8a');
    expect(chosen()).toBe(true);
    press(tree, 'Zone 8a');
    expect(chosen()).toBe(false);
  });

  describe('a saved zone opens in view, not off the end of the row', () => {
    const scroller = (tree: ReactTestRenderer) =>
      tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'zone-scroll')[0];
    /** Lay the row out: a 393 wide view, 1500 of chips, the saved chip at `x`. */
    function layOut(tree: ReactTestRenderer, x: number) {
      const row = tree.root.findAllByProps({ testID: 'zone-scroll' })[0];
      const savedChip = tree.root.findAllByProps({ testID: 'zone-saved' });
      act(() => row.props.onLayout({ nativeEvent: { layout: { width: 393 } } }));
      act(() => row.props.onContentSizeChange(1500, 36));
      act(() => savedChip[0]?.props.onLayout({ nativeEvent: { layout: { x } } }));
    }

    /** Render with a spy on the zone row's own scrollTo (what the sheet's ref holds). */
    async function renderSpied(property: Property) {
      let tree!: ReactTestRenderer;
      await act(async () => {
        tree = create(<LocationSheet property={property} onSaved={jest.fn()} onClose={jest.fn()} />);
      });
      const instance = tree.root
        .findAllByProps({ testID: 'zone-scroll' })
        .map((n) => n.instance as { scrollTo?: unknown } | null)
        .find((i) => i && typeof i.scrollTo === 'function')!;
      const scrollTo = jest.spyOn(instance as { scrollTo: (o: unknown) => void }, 'scrollTo')
        .mockImplementation(() => {});
      // The test renderer's ScrollView shares one scrollTo across instances.
      scrollTo.mockClear();
      return { tree, scrollTo };
    }

    it('scrolls once, unanimated, to the saved chip', async () => {
      const property = { ...(await propertyRepository.getOrCreateDefault()), hardinessZone: '8a' };
      const { tree, scrollTo } = await renderSpied(property);
      expect(scroller(tree)).toBeDefined();
      layOut(tree, 850);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ x: 850 - 131, animated: false });
      // A later layout pass does not yank the row back after the user scrolls.
      layOut(tree, 850);
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    it('does not scroll when no zone is saved', async () => {
      const property = await propertyRepository.getOrCreateDefault();
      const { tree, scrollTo } = await renderSpied(property);
      layOut(tree, 850);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it('the offset puts the chip a third of the way in and never leaves the scrollable range', () => {
      expect(zoneScrollOffset(850, 1500, 393)).toBe(719);
      expect(zoneScrollOffset(24, 1500, 393)).toBe(0); // first chip: stay at the start
      expect(zoneScrollOffset(1450, 1500, 393)).toBe(1107); // last chip: stop at the end
      expect(zoneScrollOffset(100, 300, 393)).toBe(0); // row shorter than the view
      expect(zoneScrollOffset(Number.NaN, 1500, 393)).toBe(0);
    });
  });

  it('Save is the one filled button, Cancel is text, and all copy is ASCII', async () => {
    const property = await propertyRepository.getOrCreateDefault();
    const { tree } = await renderSheet(property);
    const variants = tree.root
      .findAll((n) => typeof n.props.variant === 'string' && typeof n.props.label === 'string')
      .map((n) => `${n.props.label}:${n.props.variant}`);
    expect(variants).toEqual(['Save:primary', 'Cancel:text']);
    // eslint-disable-next-line no-control-regex
    expect(json(tree)).toMatch(/^[\x00-\x7F]*$/);
  });

  it('while saving the button reads Saving... and nothing can be pressed twice', async () => {
    const property = await propertyRepository.getOrCreateDefault();
    let finish!: (p: Property) => void;
    const updateSpy = jest
      .spyOn(propertyRepository, 'updateLocation')
      .mockImplementationOnce(() => new Promise<Property>((resolve) => (finish = resolve)));
    const { tree, onClose } = await renderSheet(property);
    // Start the save without waiting for it: the write is held open on purpose.
    await act(async () => {
      void tree.root
        .findAllByProps({ label: 'Save' })
        .find((n) => typeof n.props.onPress === 'function')!
        .props.onPress();
    });
    expect(json(tree)).toContain('Saving...');
    const saving = tree.root.findAllByProps({ label: 'Saving...' })[0];
    expect(saving.props.disabled).toBe(true);
    await act(async () => finish(property));
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    updateSpy.mockRestore();
  });
});
