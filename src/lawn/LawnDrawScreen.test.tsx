import { AccessibilityInfo } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import LawnDrawScreen from './LawnDrawScreen';
import type { Property, Position, Zone } from '../mow/models';

// Native modules are stubbed — this test exercises the load/save SEAMS
// (zone-parameterized I/O), not the gesture layer.
jest.mock('@rnmapbox/maps', () => {
  const React = require('react');
  const passthrough = (name: string) => (props: Record<string, unknown>) =>
    React.createElement(name, props, props.children as never);
  return {
    __esModule: true,
    default: {
      setAccessToken: jest.fn(),
      StyleURL: { Satellite: 'satellite' },
    },
    MapView: passthrough('MapView'),
    Camera: passthrough('Camera'),
    ShapeSource: passthrough('ShapeSource'),
    FillLayer: passthrough('FillLayer'),
    LineLayer: passthrough('LineLayer'),
    MarkerView: passthrough('MarkerView'),
  };
});
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
  getLastKnownPositionAsync: jest.fn().mockResolvedValue(null),
  getCurrentPositionAsync: jest.fn().mockResolvedValue(null),
  Accuracy: { Balanced: 3 },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// tabBarMetrics (the bar's box constants) pulls in the timer store.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../mow/asyncStorageRepositories', () => ({
  propertyRepository: {
    getById: jest.fn(),
    addZone: jest.fn(),
    updateZone: jest.fn(),
    deleteZone: jest.fn(),
  },
}));
jest.mock('../analytics', () => ({ analytics: { track: jest.fn() } }));
jest.mock('../geocoding', () => ({
  geocodingService: { forwardGeocode: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { propertyRepository } = require('../mow/asyncStorageRepositories');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { geocodingService } = require('../geocoding');

const SQUARE: Position[] = [
  [0, 0],
  [0.001, 0],
  [0.001, 0.001],
  [0, 0.001],
];

function property(zones: Zone[]): Property {
  return { id: 'p1', name: 'My Lawn', createdAt: 0, zones };
}

const navigation = { goBack: jest.fn(), setOptions: jest.fn() };

async function renderDraw(
  mode: 'create' | 'edit',
  zoneId?: string,
  from?: 'first_run' | 'lawn_tab',
): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <LawnDrawScreen
        navigation={navigation as never}
        route={{ params: { propertyId: 'p1', mode, zoneId, from } } as never}
      />,
    );
  });
  // Flush the preload/location effects.
  await act(async () => {});
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  propertyRepository.updateZone.mockResolvedValue(property([]));
  propertyRepository.addZone.mockResolvedValue(property([]));
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Location = require('expo-location');

const DEFAULT_CENTER: Position = [-96.8236, 33.1507];
const FIX: Position = [-97.1, 32.9];

/** The <Camera>'s current controlled target. */
function cameraCenter(tree: ReactTestRenderer): Position {
  return tree.root.findByProps({ zoomLevel: 18.5 }).props.centerCoordinate as Position;
}

/** Drive the map's onCameraChanged with a synthetic gesture / programmatic move. */
function fireCameraChange(tree: ReactTestRenderer, isGestureActive: boolean): void {
  tree.root
    .findByProps({ styleURL: 'satellite' })
    .props.onCameraChanged({ gestures: { isGestureActive } });
}

describe('LawnDrawScreen — late-GPS-fix camera guard (create mode, first zone)', () => {
  // A deferred current-position fix so a "user pan" can be interleaved between
  // mount and the fix resolving.
  let resolveFix: (v: { coords: { longitude: number; latitude: number } }) => void;

  beforeEach(() => {
    // First-ever zone: no property/zones → the effect falls through to GPS.
    propertyRepository.getById.mockResolvedValue(null);
    Location.getForegroundPermissionsAsync.mockResolvedValue({
      status: 'granted',
    });
    Location.getLastKnownPositionAsync.mockResolvedValue(null);
    Location.getCurrentPositionAsync.mockReturnValue(
      new Promise((res) => {
        resolveFix = res;
      }),
    );
  });

  it('applies the fix when it resolves before any interaction', async () => {
    const tree = await renderDraw('create');
    expect(cameraCenter(tree)).toEqual(DEFAULT_CENTER); // not yet resolved

    await act(async () => {
      resolveFix({ coords: { longitude: FIX[0], latitude: FIX[1] } });
    });

    expect(cameraCenter(tree)).toEqual(FIX);
  });

  it('discards the fix silently once the user has moved the camera', async () => {
    const tree = await renderDraw('create');

    // User pans/zooms (real gesture) before the fix lands.
    await act(async () => {
      fireCameraChange(tree, true);
    });
    await act(async () => {
      resolveFix({ coords: { longitude: FIX[0], latitude: FIX[1] } });
    });

    // Their framing is untouched — no snap to the late fix.
    expect(cameraCenter(tree)).toEqual(DEFAULT_CENTER);
  });

  it('does NOT trip the guard on a programmatic move (isGestureActive false)', async () => {
    const tree = await renderDraw('create');

    // A programmatic <Camera> write reports the gesture flag false.
    await act(async () => {
      fireCameraChange(tree, false);
    });
    await act(async () => {
      resolveFix({ coords: { longitude: FIX[0], latitude: FIX[1] } });
    });

    // The guard did not defeat itself — the fix still applies.
    expect(cameraCenter(tree)).toEqual(FIX);
  });
});

describe('LawnDrawScreen — per-zone I/O seam', () => {
  it('edit mode loads the targeted zone and Save writes back to THAT zone only', async () => {
    const zone: Zone = {
      id: 'z2',
      name: 'Back',
      vertices: SQUARE,
      areaSqFt: 500,
    };
    propertyRepository.getById.mockResolvedValue(
      property([{ id: 'z1', name: 'Front', vertices: [], areaSqFt: 100 }, zone]),
    );

    const tree = await renderDraw('edit', 'z2');

    await act(async () => {
      tree.root.findByProps({ testID: 'save-lawn' }).props.onPress();
    });

    // Wrote the loaded zone's vertices back to z2 — not addZone, not z1.
    expect(propertyRepository.updateZone).toHaveBeenCalledWith('p1', 'z2', {
      vertices: SQUARE,
    });
    expect(propertyRepository.addZone).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('loads by id from the property (round-trips zoneId to getById)', async () => {
    propertyRepository.getById.mockResolvedValue(
      property([{ id: 'z9', name: 'Side', vertices: SQUARE, areaSqFt: 300 }]),
    );

    await renderDraw('edit', 'z9');

    expect(propertyRepository.getById).toHaveBeenCalledWith('p1');
  });
});

// Regression guard for the build-10 bug: a finished/closed polygon rendered its
// vertex MarkerViews but no edges, because closing swapped the ShapeSource id
// (line→polygon) and rnmapbox silently drops the layers of a mounted source
// whose id changes. These pin the two invariants that keep it from silently
// dropping again: (1) the closed state renders BOTH the fill and the outline
// over a closed ring; (2) the ShapeSource id never changes across open→closed.
describe('LawnDrawScreen — closed polygon renders edge + fill layers', () => {
  const allSources = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => String(n.type) === 'ShapeSource');
  // The rnmapbox mock renders each layer as a function component AND the host
  // node it returns — both carry the id, so restrict to host (string-type) nodes.
  const layerById = (tree: ReactTestRenderer, id: string) =>
    tree.root.findAll((n) => typeof n.type === 'string' && n.props?.id === id);

  it('edit/closed state mounts fill + outline over a closed ring (edge-drop pin)', async () => {
    propertyRepository.getById.mockResolvedValue(
      property([{ id: 'z1', name: 'Front', vertices: SQUARE, areaSqFt: 100 }]),
    );

    const tree = await renderDraw('edit', 'z1');

    const sources = allSources(tree);
    expect(sources).toHaveLength(1);

    // Both the fill and the outline are present...
    expect(layerById(tree, 'polygon-fill')).toHaveLength(1);
    expect(layerById(tree, 'polygon-outline')).toHaveLength(1);
    // ...and the fill actually paints (not a transparent no-op) when closed.
    expect(layerById(tree, 'polygon-fill')[0].props.style.fillOpacity).toBeGreaterThan(0);

    // Geometry is a polygon whose ring is closed (last coord repeats the first).
    const geom = sources[0].props.shape.geometry;
    expect(geom.type).toBe('Polygon');
    const ring = geom.coordinates[0];
    expect(ring[ring.length - 1]).toEqual(ring[0]);
  });

  it('keeps the ShapeSource id stable across open→closed (no-teardown pin)', async () => {
    // Create mode, first zone: getById null + denied location → no camera/timer
    // side effects, so the transition is all we exercise.
    propertyRepository.getById.mockResolvedValue(null);

    const tree = await renderDraw('create');
    const map = tree.root.findByProps({ styleURL: 'satellite' });
    const tap = (coordinates: Position) =>
      act(async () => {
        map.props.onPress({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates },
        });
      });

    // Place 3 vertices — enough to close.
    await tap([0, 0]);
    await tap([0.001, 0]);
    await tap([0.001, 0.001]);

    // Open: one source, an OPEN LineString.
    let sources = allSources(tree);
    expect(sources).toHaveLength(1);
    const openId = sources[0].props.id;
    expect(sources[0].props.shape.geometry.type).toBe('LineString');

    // Close the ring.
    await act(async () => {
      tree.root.findByProps({ testID: 'done-lawn' }).props.onPress();
    });

    // SAME source id — the swap that broke build 10 must not recur — now a
    // closed Polygon, with the fill + outline still mounted.
    sources = allSources(tree);
    expect(sources).toHaveLength(1);
    expect(sources[0].props.id).toBe(openId);
    expect(sources[0].props.shape.geometry.type).toBe('Polygon');
    expect(layerById(tree, 'polygon-fill')).toHaveLength(1);
    expect(layerById(tree, 'polygon-outline')).toHaveLength(1);
  });
});

describe('LawnDrawScreen — address search (create mode)', () => {
  const searchInput = (tree: ReactTestRenderer) =>
    tree.root.findByProps({ testID: 'address-search-input' });
  const flush = () => act(async () => {});

  beforeEach(() => {
    // Create mode, first zone, denied location => falls through to DEFAULT_CENTER.
    propertyRepository.getById.mockResolvedValue(null);
    Location.getForegroundPermissionsAsync.mockResolvedValue({
      status: 'denied',
    });
  });

  async function submit(tree: ReactTestRenderer, text: string) {
    await act(async () => {
      searchInput(tree).props.onChangeText(text);
    });
    await act(async () => {
      searchInput(tree).props.onSubmitEditing();
    });
    await flush();
  }

  it('flies the controlled camera to a single geocode result on submit', async () => {
    const HIT: Position = [-97.5, 32.5];
    geocodingService.forwardGeocode.mockResolvedValue([{ label: '1 Main St', center: HIT }]);

    const tree = await renderDraw('create');
    expect(cameraCenter(tree)).toEqual(DEFAULT_CENTER);

    await submit(tree, '1 Main Street');

    expect(geocodingService.forwardGeocode).toHaveBeenCalledWith(
      '1 Main Street',
      expect.any(Object),
    );
    // Wrote through the SAME controlled camera state (D-026).
    expect(cameraCenter(tree)).toEqual(HIT);
  });

  it('does not geocode a trimmed query shorter than 3 characters', async () => {
    const tree = await renderDraw('create');
    await submit(tree, '  ab  ');
    expect(geocodingService.forwardGeocode).not.toHaveBeenCalled();
  });

  it('shows a pick list for multiple results and flies on selection', async () => {
    const A: Position = [-97.1, 32.1];
    const B: Position = [-96.2, 33.2];
    geocodingService.forwardGeocode.mockResolvedValue([
      { label: 'A Street', center: A },
      { label: 'B Street', center: B },
    ]);

    const tree = await renderDraw('create');
    await submit(tree, 'Main Street');

    // List shown; camera not moved until a pick.
    expect(cameraCenter(tree)).toEqual(DEFAULT_CENTER);
    await act(async () => {
      tree.root.findByProps({ testID: 'address-result-1' }).props.onPress();
    });
    expect(cameraCenter(tree)).toEqual(B);
  });

  it('a failed geocode leaves the draw flow intact and shows a lightweight error', async () => {
    // Any failure surfaces as [] from the service (never throws).
    geocodingService.forwardGeocode.mockResolvedValue([]);

    const tree = await renderDraw('create');
    await submit(tree, 'nowhere at all');

    // Camera unmoved — degrades silently to manual pan.
    expect(cameraCenter(tree)).toEqual(DEFAULT_CENTER);
    expect(JSON.stringify(tree.toJSON())).toContain(
      'Could not find that address. Pan the map to find your lawn.',
    );

    // Drawing still works: a map tap places a vertex.
    const map = tree.root.findByProps({ styleURL: 'satellite' });
    await act(async () => {
      map.props.onPress({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: [0, 0] },
      });
    });
    expect(JSON.stringify(tree.toJSON())).toContain('"1 point"');
    // With a point placed, the address search goes away.
    expect(tree.root.findAllByProps({ testID: 'address-search-input' })).toHaveLength(0);
  });

  it('placing the first point ends a search still in flight (no late fly-away)', async () => {
    const HIT: Position = [-97.5, 32.5];
    let resolve: (r: { label: string; center: Position }[]) => void = () => {};
    geocodingService.forwardGeocode.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );

    const tree = await renderDraw('create');
    await act(async () => {
      searchInput(tree).props.onChangeText('1 Main Street');
    });
    await act(async () => {
      searchInput(tree).props.onSubmitEditing();
    });
    const map = tree.root.findByProps({ styleURL: 'satellite' });
    await act(async () => {
      map.props.onPress({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: [0, 0] },
      });
    });
    await act(async () => {
      resolve([{ label: '1 Main St', center: HIT }]);
    });
    await flush();

    expect(cameraCenter(tree)).toEqual(DEFAULT_CENTER);
    expect(JSON.stringify(tree.toJSON())).toContain('"1 point"');
  });
});

describe('LawnDrawScreen - map credit (Mapbox terms)', () => {
  it('shows the Mapbox logo and attribution, above the floating bar', async () => {
    const tree = await renderDraw('create');
    const map = tree.root.findByType('MapView' as never);
    expect(map.props.logoEnabled).toBe(true);
    expect(map.props.attributionEnabled).toBe(true);
    // The bar is 64 tall, 16 off the bottom: the ornaments sit 8 above its top.
    expect(map.props.logoPosition).toEqual({ bottom: 88, left: 12 });
    expect(map.props.attributionPosition).toEqual({ bottom: 88, right: 12 });
  });
});

describe('LawnDrawScreen - phase 5 chrome', () => {
  const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
  const tapMap = (tree: ReactTestRenderer, coordinates: Position) =>
    act(async () => {
      tree.root.findByProps({ styleURL: 'satellite' }).props.onPress({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates },
      });
    });
  const byTestId = (tree: ReactTestRenderer, id: string) =>
    tree.root.find((n) => n.props.testID === id && typeof n.props.onPress === 'function');

  beforeEach(() => {
    propertyRepository.getById.mockResolvedValue(null);
    Location.getForegroundPermissionsAsync.mockResolvedValue({
      status: 'denied',
    });
  });

  it('create mode opens Ready to draw; toggles have no ON/OFF suffix and are switches', async () => {
    const tree = await renderDraw('create');
    expect(json(tree)).toContain('"Tap to place points"');
    const draw = byTestId(tree, 'draw-toggleDraw');
    expect(draw.props.accessibilityRole).toBe('switch');
    expect(draw.props.accessibilityState.checked).toBe(true);
    expect(json(tree)).not.toMatch(/: ON|: OFF/);
    await act(async () => draw.props.onPress());
    expect(json(tree)).toContain('"Pan to frame your lawn"');
  });

  it('announces status changes to VoiceOver, not the first status', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    try {
      const tree = await renderDraw('create');
      expect(announce).not.toHaveBeenCalledWith('Tap to place points');
      await tapMap(tree, [-97, 33]);
      expect(announce).toHaveBeenLastCalledWith('1 point, Tap to place');
    } finally {
      announce.mockRestore();
    }
  });

  it('holds announcements during a handle drag and speaks the final status once', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    try {
      const tree = await renderDraw('create');
      await tapMap(tree, [-97, 33]);
      announce.mockClear();
      const handle = tree.root.findAll((n) => typeof n.props.onDragStart === 'function')[0];
      await act(async () => handle.props.onDragStart());
      // Status changes mid-drag (stands in for the area changing on each move).
      await tapMap(tree, [-97.001, 33]);
      await tapMap(tree, [-97.001, 33.001]);
      expect(announce).not.toHaveBeenCalled();
      await act(async () => handle.props.onDragEnd());
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenLastCalledWith('3 points, Tap to place');
    } finally {
      announce.mockRestore();
    }
  });

  it('the search comes back when Undo removes the last point', async () => {
    const tree = await renderDraw('create');
    await tapMap(tree, [0, 0]);
    expect(tree.root.findAllByProps({ testID: 'address-search-input' })).toHaveLength(0);
    await act(async () => byTestId(tree, 'draw-undo').props.onPress());
    expect(tree.root.findAllByProps({ testID: 'address-search-input' })).not.toHaveLength(0);
  });

  it('Done closes onto Closed with Edit points off: area, points, white ring, 45 percent fill', async () => {
    const tree = await renderDraw('create');
    await tapMap(tree, [0, 0]);
    await tapMap(tree, [0.001, 0]);
    await tapMap(tree, [0.001, 0.001]);
    expect(json(tree)).toContain('"3 points"');
    await act(async () => byTestId(tree, 'done-lawn').props.onPress());
    expect(json(tree)).toMatch(/"[\d,]+ sq ft"/);
    expect(json(tree)).toContain('"3 points"');
    expect(byTestId(tree, 'draw-toggleEdit').props.accessibilityState.checked).toBe(false);
    const layer = (id: string) =>
      tree.root.findAll((n) => typeof n.type === 'string' && n.props?.id === id)[0];
    expect(layer('polygon-outline').props.style.lineColor).toBe('#FFFFFF');
    expect(layer('polygon-fill').props.style.fillOpacity).toBe(0.45);
  });

  it('edit mode has no Remove; a missing zone says so and goes back', async () => {
    const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    propertyRepository.getById.mockResolvedValue(property([]));
    const tree = await renderDraw('edit', 'gone');
    expect(json(tree)).not.toContain('Remove');
    expect(alert).toHaveBeenCalledWith('This zone is no longer on your lawn.', undefined, [
      expect.objectContaining({ text: 'OK' }),
    ]);
    (alert.mock.calls[0][2] as { onPress: () => void }[])[0].onPress();
    expect(navigation.goBack).toHaveBeenCalled();
    alert.mockRestore();
  });

  it('a failed zone read also says so instead of opening empty', async () => {
    const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    propertyRepository.getById.mockRejectedValue(new Error('read failed'));
    await renderDraw('edit', 'z1');
    expect(alert).toHaveBeenCalledWith(
      'This zone is no longer on your lawn.',
      undefined,
      expect.any(Array),
    );
    alert.mockRestore();
    warn.mockRestore();
  });

  it('a save failure alerts and re-enables the bar', async () => {
    const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    propertyRepository.getById.mockResolvedValue(
      property([{ id: 'z1', name: 'Front', vertices: SQUARE, areaSqFt: 100 }]),
    );
    propertyRepository.updateZone.mockRejectedValue(new Error('disk full'));
    const tree = await renderDraw('edit', 'z1');
    await act(async () => byTestId(tree, 'save-lawn').props.onPress());
    expect(alert).toHaveBeenCalledWith('Could not save your lawn', 'Please try again.');
    expect(byTestId(tree, 'save-lawn').props.disabled).toBe(false);
    expect(json(tree)).toContain('"Save lawn"');
    alert.mockRestore();
    warn.mockRestore();
  });

  it('a saved create sends lawn_traced with only where it started (D-129)', async () => {
    const { analytics } = require('../analytics');
    for (const from of [undefined, 'first_run'] as const) {
      analytics.track.mockClear();
      const tree = await renderDraw('create', undefined, from);
      await tapMap(tree, [0, 0]);
      await tapMap(tree, [0.001, 0]);
      await tapMap(tree, [0.001, 0.001]);
      await act(async () => byTestId(tree, 'done-lawn').props.onPress());
      await act(async () => byTestId(tree, 'save-lawn').props.onPress());
      expect(propertyRepository.addZone).toHaveBeenCalled();
      expect(analytics.track).toHaveBeenCalledTimes(1);
      expect(analytics.track).toHaveBeenCalledWith({
        name: 'lawn_traced',
        properties: { from: from ?? 'lawn_tab' },
      });
      tree.unmount();
    }
  });

  it('an edit save and a failed create send no lawn_traced', async () => {
    const { analytics } = require('../analytics');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    propertyRepository.getById.mockResolvedValue(
      property([{ id: 'z1', name: 'Front', vertices: SQUARE, areaSqFt: 100 }]),
    );
    const edit = await renderDraw('edit', 'z1');
    await act(async () => byTestId(edit, 'save-lawn').props.onPress());
    edit.unmount();
    propertyRepository.getById.mockResolvedValue(null);
    propertyRepository.addZone.mockRejectedValue(new Error('disk full'));
    const tree = await renderDraw('create');
    await tapMap(tree, [0, 0]);
    await tapMap(tree, [0.001, 0]);
    await tapMap(tree, [0.001, 0.001]);
    await act(async () => byTestId(tree, 'done-lawn').props.onPress());
    await act(async () => byTestId(tree, 'save-lawn').props.onPress());
    expect(analytics.track).not.toHaveBeenCalled();
    warn.mockRestore();
    alert.mockRestore();
  });

  it('more than 40 points shows the ASCII warning; the bar uses the tab bar box', async () => {
    const tree = await renderDraw('create');
    for (let i = 0; i < 41; i++) await tapMap(tree, [i * 0.0001, (i % 7) * 0.0001]);
    expect(json(tree)).toContain('That is a lot of points. Most lawns need fewer.');
    const bar = tree.root.find((n) => n.props.testID === 'draw-bar' && typeof n.type === 'string');
    const flat = Object.assign({}, ...[bar.props.style].flat());
    expect(flat).toMatchObject({
      left: 12,
      right: 12,
      bottom: 16,
      height: 64,
      borderRadius: 32,
    });
    // eslint-disable-next-line no-control-regex
    expect(json(tree)).toMatch(/^[\x00-\x7F]*$/);
  });
});
