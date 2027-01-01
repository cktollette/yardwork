import { Alert, Linking, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import StatRow from '../components/StatRow';
import type { Mow, Property } from '../mow/models';
import { colors } from '../theme';
import LocationSheet from './LocationSheet';
import ProfileScreen from './ProfileScreen';

// The binary's version and build number. Null (as on a platform that reports
// none) unless a test sets them; reset before each test.
const mockApplication: { nativeApplicationVersion: string | null; nativeBuildVersion: string | null } = {
  nativeApplicationVersion: null,
  nativeBuildVersion: null,
};
jest.mock('expo-application', () => ({
  get nativeApplicationVersion() {
    return mockApplication.nativeApplicationVersion;
  },
  get nativeBuildVersion() {
    return mockApplication.nativeBuildVersion;
  },
}));
beforeEach(() => {
  mockApplication.nativeApplicationVersion = null;
  mockApplication.nativeBuildVersion = null;
});

// Run the focus effect once, like a mount effect, without a real navigator.
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    const React = require('react');
    React.useEffect(cb, []);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
}));
// The tab-bar clearance hook reads the in-progress timer store, which hydrates
// from AsyncStorage; use the in-memory mock shipped with the package.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../reminder/ExpoReminderService', () => ({
  expoReminderService: {
    getPermission: jest.fn().mockResolvedValue('granted'),
    requestPermission: jest.fn(),
    schedule: jest.fn().mockResolvedValue(undefined),
    cancel: jest.fn().mockResolvedValue(undefined),
    scheduleReport: jest.fn().mockResolvedValue(undefined),
    cancelReport: jest.fn().mockResolvedValue(undefined),
    onTap: jest.fn(),
  },
}));
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn() },
  propertyRepository: { getOrCreateDefault: jest.fn() },
}));
jest.mock('../equipment/asyncStorageRepositories', () => ({
  equipmentRepository: { list: jest.fn() },
}));

import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { equipmentRepository } from '../equipment/asyncStorageRepositories';

const listMows = mowRepository.listMows as jest.Mock;
const getProperty = propertyRepository.getOrCreateDefault as jest.Mock;
const listEquipment = equipmentRepository.list as jest.Mock;

const NOW = Date.parse('2026-07-22T12:00:00Z');
const day = 86_400_000;
const navigate = jest.fn();

const emptyProperty: Property = { id: 'p1', name: 'My Lawn', createdAt: 0, zones: [] };
const seededProperty: Property = {
  id: 'p1',
  name: 'My Lawn',
  createdAt: 0,
  zones: [{ id: 'lawn', name: 'Lawn', vertices: [], areaSqFt: 5000, grassType: 'Fescue' }],
  locationCity: 'Dallas',
  locationRegion: 'Texas',
  locationCountry: 'US',
  hardinessZone: '8a',
};
function mow(overrides: Partial<Mow>): Mow {
  return {
    id: 'm', propertyId: 'p1', startedAt: NOW - 2 * day, endedAt: NOW - 2 * day + 1800_000,
    durationSeconds: 1800, ...overrides,
  };
}

async function render(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ProfileScreen navigation={{ navigate } as never} route={{} as never} />);
  });
  await act(async () => {});
  return tree;
}
const json = (t: ReactTestRenderer) => JSON.stringify(t.toJSON());
// A row carries its label on the ListRow's Pressable and the host view: take the first.
const press = (t: ReactTestRenderer, label: string) =>
  act(() => t.root.findAllByProps({ accessibilityLabel: label })[0].props.onPress());
/** The identity row's stat cells as "value label". */
const statCells = (t: ReactTestRenderer) =>
  t.root
    .findByType(StatRow)
    .props.cells.map((c: { value: unknown; label: string }) => `${c.value} ${c.label}`);
const hosts = (t: ReactTestRenderer, testID: string) =>
  t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID);
const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockImplementation(() => NOW);
});
afterEach(() => jest.restoreAllMocks());

describe('empty install', () => {
  beforeEach(() => {
    getProperty.mockResolvedValue(emptyProperty);
    listMows.mockResolvedValue([]);
    listEquipment.mockResolvedValue([]);
  });

  it('shows the fallback name only, gated hints (never null), and empty subtitles', async () => {
    const t = await render();
    const shown = json(t);
    expect(shown).toContain('My Lawn'); // fallback name
    expect(shown).toContain('Add location'); // discoverable link in the location slot
    // Distance is gated (no activity): the miles cell is left out and the hint
    // under the row says how to unlock it (a raw null would be a "null miles" cell).
    expect(statCells(t)).toEqual(['0 mows', '0.0 hours', '0 wk streak']);
    expect(shown).toContain('Mow with your phone or watch on you to track distance.');
    // Empty-state section subtitles.
    expect(shown).toContain('No lawn drawn yet');
    expect(shown).toContain('Garage is empty');
    // "No mows yet" appears for both Statistics and Mows rows.
    expect(shown).toContain('No mows yet');
  });

  it('with no lawn the avatar is a plain white circle', async () => {
    const t = await render();
    const avatar = hosts(t, 'lawn-avatar')[0];
    expect(flat(avatar.props.style)).toMatchObject({
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.surface,
    });
    expect(t.root.findAllByProps({ testID: 'lawn-avatar-zone' })).toHaveLength(0);
  });

  it('the placeholder row opens the location sheet', async () => {
    const t = await render();
    expect(json(t)).not.toContain('City'); // sheet closed
    press(t, 'Edit location');
    expect(json(t)).toContain('City'); // sheet opened
  });

  it('arriving from the Home reminder row opens the location sheet once', async () => {
    const setParams = jest.fn();
    let t!: ReactTestRenderer;
    await act(async () => {
      t = create(
        <ProfileScreen
          navigation={{ navigate, setParams } as never}
          route={{ params: { openLocation: true } } as never}
        />,
      );
    });
    await act(async () => {});
    expect(json(t)).toContain('City');
    expect(setParams).toHaveBeenCalledWith({ openLocation: undefined });
  });

  it('saving the zone reschedules the pre-emergent reminder for it', async () => {
    const { expoReminderService } = jest.requireMock('../reminder/ExpoReminderService');
    getProperty.mockResolvedValue(emptyProperty);
    const t = await render();
    press(t, 'Edit location');
    getProperty.mockResolvedValue({ ...emptyProperty, hardinessZone: '6a' });
    await act(async () => {
      t.root.findByType(LocationSheet).props.onSaved();
    });
    await act(async () => {});
    expect(expoReminderService.schedule).toHaveBeenCalledWith(
      new Date(2027, 3, 1, 9).getTime(),
      expect.objectContaining({ body: expect.stringContaining('Zone 6a') }),
    );
  });
});

describe('seeded', () => {
  beforeEach(() => {
    getProperty.mockResolvedValue(seededProperty);
    listMows.mockResolvedValue([
      mow({ id: 'm1', startedAt: NOW - 2 * day, activity: { steps: 2000, distanceMi: 0.9, capturedAt: 'x' } }),
      mow({ id: 'm2', startedAt: NOW - 9 * day, durationSeconds: 3600 }),
    ]);
    listEquipment.mockResolvedValue([{}, {}, {}]);
  });

  it('renders the location line, stats (incl. distance), and live subtitles', async () => {
    const t = await render();
    const shown = json(t);
    expect(shown).toContain('Dallas, Texas - Zone 8a - Fescue'); // location line
    expect(shown).toContain('  Edit'); // the link that names the action
    expect(shown).not.toContain('Add location');
    // Two mows this week and last: 1.5 hours, a 2 week streak, 0.9 miles.
    expect(statCells(t)).toEqual(['2 mows', '1.5 hours', '2 wk streak', '0.9 miles']);
    expect(shown).not.toContain('Mow with your phone'); // hint gone
    expect(shown).toContain('2 mows - '); // Statistics subtitle
    expect(shown).toContain('Last mow: 2 days ago'); // Mows subtitle
    expect(shown).toContain('1 zone - 5,000 sq ft'); // My Lawn subtitle
    expect(shown).toContain('3 pieces'); // Garage subtitle
  });

  it('one mow reads "1 mow" in the stat row and the Statistics subtitle', async () => {
    listMows.mockResolvedValue([mow({ id: 'm1' })]);
    const t = await render();
    expect(statCells(t)[0]).toBe('1 mow');
    expect(json(t)).toContain('1 mow - 0.5h');
    expect(json(t)).not.toContain('1 mows');
  });

  it('the stat row sits on the ground between two hairlines', async () => {
    const t = await render();
    expect(t.root.findByType(StatRow).props.on).toBe('ground');
    const band = t.root.findByType(StatRow).parent!;
    expect(flat(band.props.style)).toMatchObject({
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.hairlineOnGround,
    });
  });

  it('draws the lawn outline in the avatar: lawnFill with a primary edge', async () => {
    getProperty.mockResolvedValue({
      ...seededProperty,
      zones: [
        {
          id: 'lawn',
          name: 'Lawn',
          areaSqFt: 5000,
          vertices: [
            [-96.8, 32.8],
            [-96.7998, 32.8],
            [-96.7998, 32.8002],
            [-96.8, 32.8002],
          ],
        },
      ],
    });
    const t = await render();
    const zones = t.root.findAllByProps({ testID: 'lawn-avatar-zone' });
    expect(zones.length).toBeGreaterThan(0);
    expect(zones[0].props).toMatchObject({ fill: colors.lawnFill, stroke: colors.primary });
  });

  it('a lawn whose vertices cannot be drawn falls back to the plain circle', async () => {
    const t = await render(); // seeded zone has no vertices
    expect(hosts(t, 'lawn-avatar')).toHaveLength(1);
    expect(t.root.findAllByProps({ testID: 'lawn-avatar-zone' })).toHaveLength(0);
  });

  it('has no title bar: content starts under the status bar and clears the tab bar', async () => {
    const t = await render();
    const scroll = t.root.findAll(
      (n) => typeof n.type === 'string' && n.props.contentContainerStyle !== undefined,
    )[0];
    const content = flat(scroll.props.contentContainerStyle);
    expect(content.paddingTop).toBe(59 + 24);
    expect(content.paddingBottom).toBe(110);
  });

  it('list rows are divided by hairlines inside the card, the first one is not', async () => {
    const t = await render();
    const row = (label: string) =>
      t.root
        .findAllByProps({ accessibilityLabel: label })
        .find((n) => typeof n.props.style === 'function')!;
    expect(flat(row('Statistics').props.style({ pressed: false })).borderTopWidth).toBeUndefined();
    for (const label of ['Mows', 'My Lawn', 'Garage']) {
      expect(flat(row(label).props.style({ pressed: false }))).toMatchObject({
        borderTopWidth: 1,
        borderTopColor: colors.hairlineOnSurface,
      });
    }
    expect(hosts(t, 'chevron')).toHaveLength(5); // four sections and feedback
  });

  it('all copy is ASCII', async () => {
    // eslint-disable-next-line no-control-regex
    expect(json(await render())).toMatch(/^[\x00-\x7F]*$/);
  });

  it('rows navigate to the right routes (Statistics is not orphaned)', async () => {
    const t = await render();
    press(t, 'Statistics');
    expect(navigate).toHaveBeenCalledWith('Statistics');
    press(t, 'Mows');
    expect(navigate).toHaveBeenCalledWith('Log');
    press(t, 'My Lawn');
    expect(navigate).toHaveBeenCalledWith('Lawn');
    press(t, 'Garage');
    expect(navigate).toHaveBeenCalledWith('Garage');
  });

  it('tapping the location line (with its Edit affordance) opens the sheet', async () => {
    const t = await render();
    expect(json(t)).not.toContain('City');
    press(t, 'Edit location');
    expect(json(t)).toContain('City');
  });
});

describe('ProfileScreen — load error', () => {
  it('renders the error state (not an eternal blank) when a read rejects', async () => {
    getProperty.mockRejectedValue(new Error('read failed'));
    listMows.mockResolvedValue([]);
    listEquipment.mockResolvedValue([]);

    const t = await render();
    expect(json(t)).toContain("Couldn't load");
    expect(json(t)).toContain('Retry');
  });

  it('keeps the feedback card above the floating tab bar on the error state', async () => {
    getProperty.mockRejectedValue(new Error('read failed'));
    listMows.mockResolvedValue([]);
    listEquipment.mockResolvedValue([]);

    const t = await render();
    const footer = t.root
      .findAll((n) => typeof n.type === 'string' && n.props.style !== undefined)
      .map((n) => flat(n.props.style))
      .find((style) => style.paddingBottom === 110);
    expect(footer).toBeDefined();
  });
});

describe('send feedback', () => {
  beforeEach(() => {
    getProperty.mockResolvedValue(emptyProperty);
    listMows.mockResolvedValue([]);
    listEquipment.mockResolvedValue([]);
  });

  it('opens a prefilled email to the contact address and navigates nowhere', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();
    await act(async () => {
      await tree.root.findAllByProps({ accessibilityLabel: 'Send feedback' })[0].props.onPress();
    });
    expect(openURL).toHaveBeenCalledTimes(1);
    const url = openURL.mock.calls[0][0];
    expect(url.startsWith('mailto:klippaapp@gmail.com?subject=Klippa%20feedback&body=')).toBe(true);
    expect(decodeURIComponent(url)).toMatch(/Klippa [\d.]+ - (iOS|Android) \S+$/);
    expect(alert).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('puts the version and build number of the installed binary in the diagnostics line', async () => {
    mockApplication.nativeApplicationVersion = '1.0.0';
    mockApplication.nativeBuildVersion = '18';
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await render();
    await act(async () => {
      await tree.root.findAllByProps({ accessibilityLabel: 'Send feedback' })[0].props.onPress();
    });
    expect(decodeURIComponent(openURL.mock.calls[0][0])).toMatch(
      /Klippa 1\.0\.0 \(18\) - (iOS|Android) \S+$/,
    );
  });

  it('tells the user the address when no mail app can open the link', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render();
    await act(async () => {
      await tree.root.findAllByProps({ accessibilityLabel: 'Send feedback' })[0].props.onPress();
    });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe('Could not open your mail app');
    expect(alert.mock.calls[0][1]).toContain('klippaapp@gmail.com');
  });

  it('stays reachable from the error state when the profile read rejects', async () => {
    getProperty.mockRejectedValue(new Error('storage down'));
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const tree = await render();
    expect(json(tree)).toContain("Couldn't load");
    await act(async () => {
      await tree.root.findAllByProps({ accessibilityLabel: 'Send feedback' })[0].props.onPress();
    });
    expect(openURL).toHaveBeenCalledTimes(1);
  });
});

describe('usage data switch (D-107)', () => {
  // The real store over the AsyncStorage mock; the analytics singleton is a
  // no-op in tests, so only its setConsent call is watched.
  const { CONSENT_KEY } = jest.requireActual('../analytics/consent');
  const { analytics } = jest.requireActual('../analytics');
  const AsyncStorage = jest.requireMock('@react-native-async-storage/async-storage');
  const theSwitch = (t: ReactTestRenderer) =>
    t.root.findAll(
      (n) =>
        n.props.accessibilityLabel === 'Share anonymous usage data' &&
        typeof n.props.onValueChange === 'function',
    )[0];

  beforeEach(async () => {
    await AsyncStorage.clear();
    getProperty.mockResolvedValue(emptyProperty);
    listMows.mockResolvedValue([]);
    listEquipment.mockResolvedValue([]);
  });

  /** The link (a pressable with role link) whose text is `label`; fails loudly if missing. */
  const linkFor = (t: ReactTestRenderer, label: string) => {
    const link = t.root
      .findAllByProps({ accessibilityRole: 'link' })
      .filter((n) => typeof n.props.onPress === 'function')
      .find((n) => n.findAllByType(Text).some((x) => x.props.children === label));
    if (!link) throw new Error(`no link labelled ${label}`);
    return link;
  };

  it('is on when never touched, with its copy and the trust link', async () => {
    const t = await render();
    expect(theSwitch(t).props.value).toBe(true);
    expect(json(t)).toContain('Usage events and crash reports. Never sold.');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await act(async () => {
      await t.root
        .findAllByProps({ accessibilityRole: 'link' })
        .find((n) => typeof n.props.onPress === 'function')!
        .props.onPress();
    });
    expect(openURL).toHaveBeenCalledWith('https://getklippa.com/trust.html');
  });

  it('links the privacy policy itself beside What we collect', async () => {
    const t = await render();
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await act(async () => {
      await linkFor(t, 'Privacy policy').props.onPress();
    });
    expect(openURL).toHaveBeenCalledWith('https://getklippa.com/privacy.html');
  });

  it('credits the weather sources, each linking to its site', async () => {
    const t = await render();
    expect(json(t)).toContain('Weather data by');
    expect(json(t)).toContain('(CC BY 4.0) and');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    for (const [label, url] of [
      ['Open-Meteo.com', 'https://open-meteo.com/'],
      ['OpenWeather', 'https://openweathermap.org/'],
    ]) {
      await act(async () => {
        await linkFor(t, label).props.onPress();
      });
      expect(openURL).toHaveBeenCalledWith(url);
    }
  });

  it('says which numbers come from Apple Health', async () => {
    expect(json(await render())).toContain('come from Apple Health, with your permission.');
  });

  it('a link that cannot open says where to find the page', async () => {
    const t = await render();
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await act(async () => {
      await linkFor(t, 'Privacy policy').props.onPress();
    });
    expect(alert).toHaveBeenCalledWith(
      'Could not open the page',
      'Visit getklippa.com/privacy.html to read the privacy policy.',
    );
  });

  it('turning it off saves it, then stops analytics', async () => {
    const setConsent = jest.spyOn(analytics, 'setConsent');
    const t = await render();
    await act(async () => {
      theSwitch(t).props.onValueChange(false);
    });
    expect(JSON.parse(await AsyncStorage.getItem(CONSENT_KEY))).toEqual({ v: 1, enabled: false });
    expect(setConsent).toHaveBeenCalledWith(false);
    expect(theSwitch(t).props.value).toBe(false);
  });

  it('shows off when saved off, and off when the saved value is unreadable', async () => {
    await AsyncStorage.setItem(CONSENT_KEY, JSON.stringify({ v: 1, enabled: false }));
    expect(theSwitch(await render()).props.value).toBe(false);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await AsyncStorage.setItem(CONSENT_KEY, 'garbage');
    expect(theSwitch(await render()).props.value).toBe(false);
  });

  it('a failed save flips it back and says so, and analytics is untouched', async () => {
    const setConsent = jest.spyOn(analytics, 'setConsent');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const t = await render();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
    await act(async () => {
      theSwitch(t).props.onValueChange(false);
    });
    expect(theSwitch(t).props.value).toBe(true);
    expect(alert).toHaveBeenCalledWith('Could not save setting', 'Please try again.');
    expect(setConsent).not.toHaveBeenCalled();
  });
});
