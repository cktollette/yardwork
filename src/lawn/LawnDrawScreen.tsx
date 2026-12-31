import Mapbox, {
  Camera,
  FillLayer,
  LineLayer,
  MarkerView,
  type MapView as MapViewType,
  MapView,
  ShapeSource,
} from '@rnmapbox/maps';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Keyboard,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import type { Position } from '../mow/models';
import type { RootStackParamList } from '../mow/navigation';
import { propertyRepository } from '../mow/asyncStorageRepositories';
import { MIN_BOUNDARY_VERTICES } from '../mow/repositories';
import { edgeMidpoints, insertMidpoint } from './midpoints';
import { colors, radii, shadows, spacing, typography } from '../theme';
import { TAB_BAR_BOTTOM_GAP, TAB_BAR_HEIGHT, TAB_BAR_INSET } from '../navigation/tabBarMetrics';
import { drawChrome, type ChromeSlot, type SlotAction } from './drawChrome';
import { computeAreaSqFt } from './area';
import { polygonCentroid } from './centroid';
import { poolZoneVertices } from './zones';
import {
  CURRENT_POSITION_TIMEOUT_MS,
  decideLocationFlow,
  pickCameraCenter,
  withTimeout,
} from './location';
import { isUserCameraGesture, shouldApplyResolvedFix } from './cameraGuard';
import { geocodingService, type GeocodeResult } from '../geocoding';
import { analytics } from '../analytics';

/**
 * Draw / edit the lawn polygon on a Mapbox satellite layer.
 *
 * Gesture model (proven in the spike): an explicit Draw toggle separates
 * panning from editing. Draw OFF → the map pans/zooms and handles are inert, so
 * you can frame the yard. Draw ON → tapping the map appends a vertex, dragging
 * a handle moves it (immediately — no long-press), and tapping the first vertex
 * closes the ring. The gesture layer operates purely on local `vertices` state
 * and is zone-agnostic; only the load/save seams and camera framing are
 * parameterized by zone. In edit mode it loads and writes back ONE zone (by
 * zoneId); in create mode it adds a new zone.
 */

type Props = NativeStackScreenProps<RootStackParamList, 'LawnDraw'>;

const DEFAULT_CENTER: Position = [-96.8236, 33.1507]; // suburban default when location is unavailable
const DEFAULT_ZOOM = 18.5;
// Camera animation for a geocode fly-to (create mode). Every other camera write
// (edit preload, location resolve) stays instant at 0.
const GEOCODE_FLY_MS = 600;
// Below this (after trimming) an address search is too vague to fire.
const MIN_QUERY_LEN = 3;
const ACCENT = colors.primary;
// The closed ring's fill: `primary` at 45 percent.
const CLOSED_FILL_OPACITY = 0.45;
// Past this the boundary is almost certainly over-tapped, not genuinely complex.
// A soft warning only — drawing is never blocked.
const SOFT_VERTEX_WARN = 40;

export default function LawnDrawScreen({ route, navigation }: Props) {
  const { propertyId, mode, zoneId, from = 'lawn_tab' } = route.params;
  const insets = useSafeAreaInsets();

  const [vertices, setVertices] = useState<Position[]>([]);
  const [drawMode, setDrawMode] = useState(mode === 'create');
  const [closed, setClosed] = useState(false);
  const [loading, setLoading] = useState(mode === 'edit');
  const [saving, setSaving] = useState(false);
  // Disabled for the duration of a vertex drag so the map's native pan gesture
  // can't steal the touch mid-drag. See beginVertexDrag/endVertexDrag.
  const [mapScrollEnabled, setMapScrollEnabled] = useState(true);
  const dragging = !mapScrollEnabled;

  // The controlled camera target. Both modes feed this ONE state — edit mode
  // sets it to the saved polygon's first vertex, create mode sets it to the
  // user's location once resolved. It is intentionally NOT derived from
  // `vertices` (which change on every tap): a controlled camera bound to live
  // vertices would snap the map while drawing. It only changes at deliberate
  // moments, so re-renders during drawing leave the camera untouched.
  const [cameraCenter, setCameraCenter] = useState<Position>(DEFAULT_CENTER);
  // Camera animation duration, lifted to state so a geocode can "fly" (~600ms)
  // through the SAME controlled camera (D-026) while every other write stays
  // instant. Never a second camera-control path.
  const [cameraAnimationMs, setCameraAnimationMs] = useState(0);

  // Address search (create mode only): submit-only, no autocomplete. Assistive —
  // the at-home user with location permission never needs it.
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  // True while the search field holds focus, so a map tap can be dismiss-only.
  const searchFocusedRef = useRef(false);
  // Cancels a superseded (or unmounted) in-flight geocode.
  const searchAbortRef = useRef<AbortController | null>(null);

  const canClose = vertices.length >= MIN_BOUNDARY_VERTICES && !closed;
  const areaSqFt = useMemo(() => computeAreaSqFt(vertices), [vertices]);

  // Live values the once-created PanResponders read without going stale.
  const drawModeRef = useRef(drawMode);
  const canCloseRef = useRef(canClose);
  useEffect(() => {
    drawModeRef.current = drawMode;
  }, [drawMode]);
  useEffect(() => {
    canCloseRef.current = canClose;
  }, [canClose]);

  // Live vertex count for the create-mode location effect: it runs once on
  // mount, so it must read the current count through a ref (not the stale
  // closure) to decide whether a late GPS refine would disturb active drawing.
  const verticesLenRef = useRef(vertices.length);
  useEffect(() => {
    verticesLenRef.current = vertices.length;
  }, [vertices.length]);

  // Late-GPS-fix guard: has the user taken over the camera (pan/zoom) since
  // mount? A ref, not state — the async location effect reads it through a live
  // closure, and flipping it must not re-render. Session-scoped UI state: a
  // fresh component instance starts false, so it resets per screen mount and is
  // never persisted. Set once, from a genuine gesture only (see below).
  const userMovedCameraRef = useRef(false);
  // onCameraChanged fires for BOTH programmatic <Camera> writes and user
  // gestures; isUserCameraGesture keeps only the latter, so a programmatic
  // recenter can't mark the camera user-touched and defeat the guard.
  const handleCameraChanged = useCallback((state: unknown) => {
    if (!userMovedCameraRef.current && isUserCameraGesture(state as never)) {
      userMovedCameraRef.current = true;
    }
  }, []);

  // Disable the native-stack interactive pop/back-swipe (D-012) for the WHOLE
  // time draw mode is on, not just during a drag. The pop recognizer lives
  // above the map and can claim a left-side touch before onPanResponderGrant
  // fires (a pressure-dependent race), so scoping to draw mode removes the race
  // entirely rather than trying to win it. Two explicit exits (Save/Cancel)
  // mean losing edge swipe-back here traps nobody.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !drawMode });
  }, [drawMode, navigation]);

  // CRITICAL safety net: always restore the back-swipe on unmount. Exiting via
  // Save or Cancel while draw mode is on must not leak a disabled swipe-back
  // into the rest of the app. `navigation` is stable, so this cleanup runs on
  // unmount.
  useEffect(() => {
    return () => {
      navigation.setOptions({ gestureEnabled: true });
    };
  }, [navigation]);

  const mapRef = useRef<MapViewType | null>(null);
  // The map's window offset, so a screen-space drag point can be translated
  // into the map view's own coordinate space for getCoordinateFromView.
  const mapOffset = useRef({ x: 0, y: 0 });
  const measureMap = useCallback(() => {
    // measure() on the native ref lands the on-screen origin into mapOffset.
    // @ts-expect-error rnmapbox's ref exposes the RN measure() at runtime.
    mapRef.current?.measure?.((_x, _y, _w, _h, pageX, pageY) => {
      mapOffset.current = { x: pageX ?? 0, y: pageY ?? 0 };
    });
  }, []);

  // Edit mode: preload the zone's saved vertices (already a closed, valid ring).
  useEffect(() => {
    if (mode !== 'edit') return;
    let active = true;
    const gone = () => {
      Alert.alert('This zone is no longer on your lawn.', undefined, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    };
    (async () => {
      let zone;
      try {
        const property = await propertyRepository.getById(propertyId);
        zone = property?.zones.find((z) => z.id === zoneId);
      } catch (e) {
        if (__DEV__) console.warn(`[lawn-draw] zone read failed: ${String(e)}`);
      }
      if (!active) return;
      if (zone && zone.vertices.length >= MIN_BOUNDARY_VERTICES) {
        setVertices(zone.vertices);
        setClosed(true);
        // Same controlled camera state create mode uses: center on the zone.
        setCameraCenter(zone.vertices[0]);
        setLoading(false);
      } else {
        // Unreadable or deleted: say so and leave, never an empty edit screen.
        gone();
      }
    })();
    return () => {
      active = false;
    };
  }, [mode, propertyId, zoneId, navigation]);

  // Create mode: center the camera on the user's location. This is the impure
  // shell around ./location's pure helpers — it calls expo-location and feeds
  // the results through them, updating `cameraCenter`. Any failure path
  // (denied / unavailable / timeout) simply never updates it, leaving
  // DEFAULT_CENTER silently. Edit mode centers on the saved polygon instead and
  // never asks for location.
  useEffect(() => {
    if (mode !== 'create') return;
    let active = true;
    (async () => {
      // Adding another zone: frame the extent of the existing zones — the user
      // is adding (say) their back yard, so the map should already be at their
      // house. The first-ever zone has none, so it falls through to the
      // location-resolve flow below.
      const property = await propertyRepository.getById(propertyId);
      if (!active) return;
      const existingCentroid = property ? polygonCentroid(poolZoneVertices(property.zones)) : null;
      if (existingCentroid) {
        setCameraCenter(existingCentroid);
        return;
      }

      const { status } = await Location.getForegroundPermissionsAsync();
      let gate = decideLocationFlow(status as any);
      // Only prompt when undetermined; a prior denial goes straight to fallback.
      if (gate === 'request') {
        const requested = await Location.requestForegroundPermissionsAsync();
        gate = decideLocationFlow(requested.status as any);
      }
      if (!active || gate !== 'proceed') return;

      // Instant center from the last known fix, if any. Guarded like the refine:
      // if the user has already grabbed the camera (or started drawing) in the
      // brief window before this resolves, we leave their framing alone.
      const lastKnown = await Location.getLastKnownPositionAsync();
      if (
        active &&
        lastKnown &&
        shouldApplyResolvedFix({
          userMovedCamera: userMovedCameraRef.current,
          hasDrawnVertices: verticesLenRef.current > 0,
        })
      ) {
        setCameraCenter(pickCameraCenter(lastKnown.coords, DEFAULT_CENTER));
      }

      // Refine with a fresh fix, bounded by a timeout so we never hang.
      try {
        const current = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }),
          CURRENT_POSITION_TIMEOUT_MS,
        );
        // Discard the late fix once the user has taken over the camera — whether
        // by drawing a vertex or by panning/zooming to frame their yard. The
        // camera-interaction half closes the pre-existing gap where a manual pan
        // before the first vertex was still overridden by this refine.
        if (
          active &&
          shouldApplyResolvedFix({
            userMovedCamera: userMovedCameraRef.current,
            hasDrawnVertices: verticesLenRef.current > 0,
          })
        ) {
          setCameraCenter(pickCameraCenter(current.coords, DEFAULT_CENTER));
        }
      } catch {
        // Timeout / unavailable: keep last-known (or DEFAULT_CENTER).
      }
    })();
    return () => {
      active = false;
    };
    // Runs once on mount for create mode; vertices is read live via closure and
    // must not re-trigger the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, propertyId]);

  const screenToCoord = useCallback(
    async (pageX: number, pageY: number): Promise<Position | null> => {
      const map = mapRef.current;
      if (!map) return null;
      const localPoint: [number, number] = [
        pageX - mapOffset.current.x,
        pageY - mapOffset.current.y,
      ];
      try {
        const coord = await map.getCoordinateFromView(localPoint);
        return coord as Position;
      } catch {
        return null;
      }
    },
    [],
  );

  const handleMapPress = useCallback(
    (feature: GeoJSON.Feature) => {
      // A tap while the search field holds focus is dismiss-only: close the
      // keyboard and swallow the tap, never placing a vertex.
      if (searchFocusedRef.current) {
        Keyboard.dismiss();
        searchFocusedRef.current = false;
        return;
      }
      if (!drawMode || closed) return;
      if (feature.geometry?.type !== 'Point') return;
      const coord = feature.geometry.coordinates as Position;
      // The first point hides the search field, so end any search still in
      // flight: a late single hit must not fly the camera off the lawn being
      // drawn, and a stale not-found note must not come back after Undo.
      searchAbortRef.current?.abort();
      searchAbortRef.current = null;
      setSearching(false);
      setSearchResults([]);
      setSearchFailed(false);
      setVertices((v) => [...v, coord]);
    },
    [drawMode, closed],
  );

  // Fly the controlled camera to a geocoded point (create mode). A geocode pick
  // is a deliberate camera takeover, so mark the camera user-owned — this both
  // routes through the single controlled-camera state (D-026) and stops the
  // create-mode late-GPS-fix refine from yanking the camera back (cameraGuard).
  const flyToGeocode = useCallback((center: Position) => {
    userMovedCameraRef.current = true;
    setCameraAnimationMs(GEOCODE_FLY_MS);
    setCameraCenter(center);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchFailed(false);
  }, []);

  const selectResult = useCallback(
    (result: GeocodeResult) => {
      flyToGeocode(result.center);
      clearSearch();
      Keyboard.dismiss();
      searchFocusedRef.current = false;
    },
    [flyToGeocode, clearSearch],
  );

  // Submit-only forward geocode (no autocomplete). Requires a trimmed query of
  // at least MIN_QUERY_LEN. A single hit flies immediately; multiple hits show a
  // pick list; zero hits (or any failure — the service returns []) degrade to a
  // lightweight error and manual pan. Never blocks the draw flow (D-040 spirit).
  const runAddressSearch = useCallback(async () => {
    const q = searchQuery.trim();
    if (q.length < MIN_QUERY_LEN) return;

    searchAbortRef.current?.abort(); // supersede any prior in-flight search
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setSearchFailed(false);
    setSearchResults([]);
    try {
      const results = await geocodingService.forwardGeocode(q, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return; // superseded or unmounted
      if (results.length === 0) {
        setSearchFailed(true);
      } else if (results.length === 1) {
        flyToGeocode(results[0].center);
        clearSearch();
      } else {
        setSearchResults(results);
      }
    } catch (e) {
      // A network failure reads the same as not found: the next move is the same.
      if (controller.signal.aborted) return;
      if (__DEV__) console.warn(`[lawn-draw] address search failed: ${String(e)}`);
      setSearchFailed(true);
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }, [searchQuery, flyToGeocode, clearSearch]);

  // Cancel any in-flight geocode on unmount.
  useEffect(() => {
    return () => searchAbortRef.current?.abort();
  }, []);

  const moveVertex = useCallback(
    (index: number, pageX: number, pageY: number) => {
      screenToCoord(pageX, pageY).then((coord) => {
        if (!coord) return;
        setVertices((v) => v.map((p, i) => (i === index ? coord : p)));
      });
    },
    [screenToCoord],
  );

  // Drag lifecycle: freeze the map's pan on touch-down so the native recognizer
  // never competes with the handle's PanResponder, and always restore it when
  // the drag ends — including on TERMINATE, so a gesture lost to the system
  // can never leave the map permanently frozen. setState setters are stable, so
  // these stay referentially stable for the once-created PanResponder.
  // (The navigation back-swipe is handled separately, scoped to draw mode.)
  // draggingRef lets a handle refuse a second finger while another handle is dragging.
  const draggingRef = useRef(false);
  const beginVertexDrag = useCallback(() => {
    draggingRef.current = true;
    setMapScrollEnabled(false);
  }, []);
  const endVertexDrag = useCallback(() => {
    draggingRef.current = false;
    setMapScrollEnabled(true);
  }, []);

  // Mid-edge handles, only on a closed ring with Edit points on. Dragging one adds the
  // edge's middle as a point on the first real movement and then moves that new point; a
  // plain tap adds nothing (Undo does not work on a closed ring, so a stray touch must not
  // add a point). The handles hold still (and go invisible) for the length of any drag:
  // the touched one must stay mounted where it was so its gesture is never lost, and
  // handles sliding under the finger would read as noise.
  const liveMidpoints = useMemo(
    () => (closed && drawMode ? edgeMidpoints(vertices) : []),
    [closed, drawMode, vertices],
  );
  const midpointsRef = useRef(liveMidpoints);
  if (!dragging) midpointsRef.current = liveMidpoints;
  const midpoints = midpointsRef.current;
  const insertAtEdge = useCallback((edge: number) => {
    setVertices((v) => insertMidpoint(v, edge));
  }, []);

  // Closing the ring lands on Closed with Edit points off (spec state table).
  const close = useCallback(() => {
    setClosed(true);
    setDrawMode(false);
  }, []);

  const tapVertex = useCallback(
    (index: number) => {
      // Tapping the first vertex closes the ring, once it's a polygon.
      if (index === 0 && canCloseRef.current) close();
    },
    [close],
  );

  const undo = useCallback(() => {
    if (closed) return;
    setVertices((v) => v.slice(0, -1));
  }, [closed]);

  const redraw = useCallback(() => {
    setVertices([]);
    setClosed(false);
    setDrawMode(true);
  }, []);

  const save = useCallback(async () => {
    if (vertices.length < MIN_BOUNDARY_VERTICES) return;
    setSaving(true);
    try {
      // Edit → write back to THIS zone only; create → add a new zone.
      if (mode === 'edit' && zoneId) {
        await propertyRepository.updateZone(propertyId, zoneId, { vertices });
      } else {
        await propertyRepository.addZone(propertyId, { vertices });
        // Categories only: where the trace started. No size, count, or place.
        analytics.track({ name: 'lawn_traced', properties: { from } });
      }
      navigation.goBack();
    } catch (err) {
      setSaving(false);
      if (__DEV__) console.warn(`[lawn-draw] save failed: ${String(err)}`);
      Alert.alert('Could not save your lawn', 'Please try again.');
    }
  }, [vertices, propertyId, mode, zoneId, from, navigation]);

  const cancel = useCallback(() => {
    if (vertices.length === 0 || saving) {
      navigation.goBack();
      return;
    }
    Alert.alert('Discard this lawn?', 'Your drawing will not be saved.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => navigation.goBack(),
      },
    ]);
  }, [vertices.length, saving, navigation]);

  const lineShape = useMemo<GeoJSON.Feature<GeoJSON.LineString>>(
    () => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: vertices },
    }),
    [vertices],
  );

  const polygonShape = useMemo<GeoJSON.Feature<GeoJSON.Polygon>>(
    () => ({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [vertices.length ? [...vertices, vertices[0]] : []],
      },
    }),
    [vertices],
  );

  const overWarn = vertices.length > SOFT_VERTEX_WARN;
  const chrome = drawChrome({
    vertexCount: vertices.length,
    closed,
    editing: drawMode,
    saving,
    areaSqFt,
  });

  // VoiceOver: iOS ignores accessibilityLiveRegion (Android only), so announce
  // the status pill when it changes. Not on first render (the screen's own
  // focus reads it then), and not during a handle drag, where the area changes
  // on every move: the final status is announced once when the drag ends.
  const statusSpoken = [chrome.statusLead, chrome.statusDetail].filter(Boolean).join(', ');
  const spokenRef = useRef<string | null>(null);
  useEffect(() => {
    if (dragging) return;
    if (spokenRef.current === null) {
      spokenRef.current = statusSpoken;
      return;
    }
    if (spokenRef.current === statusSpoken) return;
    spokenRef.current = statusSpoken;
    AccessibilityInfo.announceForAccessibility(statusSpoken);
  }, [statusSpoken, dragging]);
  const toggleMode = () => setDrawMode((d) => !d);
  const slotActions: Record<SlotAction, () => void> = {
    toggleDraw: toggleMode,
    toggleEdit: toggleMode,
    undo,
    done: close,
    redraw,
    save,
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.textOnColor} />
        <CancelPill top={insets.top + 8} onPress={cancel} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={(r) => {
          mapRef.current = r;
        }}
        style={styles.map}
        styleURL={Mapbox.StyleURL.Satellite}
        onPress={handleMapPress}
        onCameraChanged={handleCameraChanged}
        onDidFinishLoadingMap={measureMap}
        onLayout={measureMap}
        scrollEnabled={mapScrollEnabled}
        scaleBarEnabled={false}
        // Mapbox's terms require its logo and attribution on the map: they may
        // move, never hide. Both sit just above the floating bar, logo left,
        // the attribution button right, clear of every control.
        logoEnabled
        logoPosition={MAP_LOGO_POSITION}
        attributionEnabled
        attributionPosition={MAP_ATTRIBUTION_POSITION}
      >
        <Camera
          centerCoordinate={cameraCenter}
          zoomLevel={DEFAULT_ZOOM}
          animationDuration={cameraAnimationMs}
        />

        {/* ONE ShapeSource for the whole draw→close lifecycle; its id never
            changes. Swapping a mounted ShapeSource's id (line→polygon) is
            unsupported by rnmapbox — it keeps the original native source and
            silently drops the new layers, which is how build 10 lost every
            closed polygon's edges on create→Done (edit mode, mounted closed
            from the start, was unaffected). We swap only the SHAPE: an open
            LineString while drawing, a closed Polygon once done. The fill has
            nothing to fill until the geometry is a polygon; the outline draws
            in both states. */}
        {vertices.length >= 2 && (
          <ShapeSource id="draw" shape={closed ? polygonShape : lineShape}>
            <FillLayer
              id="polygon-fill"
              style={{
                fillColor: colors.primary,
                fillOpacity: closed ? CLOSED_FILL_OPACITY : 0,
              }}
            />
            <LineLayer id="polygon-outline" style={{ lineColor: colors.mapChrome, lineWidth: 3 }} />
          </ShapeSource>
        )}

        {/* Markers stack in the order they are added natively, not in JSX order. Both
            lists are keyed by the midpoint count, so whenever the handles change (Edit
            points on, or a drag that added a point ends) all of them remount, midpoints
            first: a vertex always sits above a midpoint where the two overlap on a short
            edge. The count is frozen during a drag, so nothing under the finger remounts. */}
        {midpoints.map((m, i) => (
          <MidpointHandle
            key={`mid-${midpoints.length}-${i}`}
            edge={i}
            edgeCount={midpoints.length}
            coordinate={m}
            hidden={dragging}
            draggingRef={draggingRef}
            onInsert={insertAtEdge}
            onDrag={moveVertex}
            onDragStart={beginVertexDrag}
            onDragEnd={endVertexDrag}
          />
        ))}

        {vertices.map((v, i) => (
          <VertexHandle
            key={`vertex-${midpoints.length}-${i}`}
            index={i}
            coordinate={v}
            isFirst={i === 0}
            drawModeRef={drawModeRef}
            draggingRef={draggingRef}
            onDrag={moveVertex}
            onTap={tapVertex}
            onDragStart={beginVertexDrag}
            onDragEnd={endVertexDrag}
          />
        ))}
      </MapView>

      <CancelPill top={insets.top + 8} onPress={cancel} />
      <View
        style={[styles.statusPill, { top: insets.top + 8 }]}
        accessible
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        testID="draw-status"
      >
        <Text style={styles.statusLead} numberOfLines={1}>
          {chrome.statusLead}
        </Text>
        {chrome.statusDetail !== null && (
          <Text style={styles.statusDetail} numberOfLines={1}>
            {chrome.statusDetail}
          </Text>
        )}
      </View>

      {/* Assistive address search: create mode, only while there are 0 points
          (it comes back if Undo removes the last one). Submit-only. */}
      {mode === 'create' && !closed && vertices.length === 0 && (
        <View style={[styles.searchWrap, { top: insets.top + 8 + PILL_HEIGHT + 8 }]}>
          <View style={styles.searchField}>
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => {
                searchFocusedRef.current = true;
              }}
              onBlur={() => {
                searchFocusedRef.current = false;
              }}
              onSubmitEditing={runAddressSearch}
              returnKeyType="search"
              placeholder="Search an address to find your lawn"
              placeholderTextColor={colors.textMuted}
              autoCorrect={false}
              autoCapitalize="words"
              testID="address-search-input"
            />
            {searching && <ActivityIndicator color={colors.primary} />}
          </View>

          {searchFailed && (
            <View style={styles.noteCard}>
              <Text style={styles.noteText}>
                Could not find that address. Pan the map to find your lawn.
              </Text>
            </View>
          )}

          {searchResults.length > 0 && (
            // The shadow sits on an outer view: the inner one clips the
            // rows to the radius, and a clipping view drops its own shadow.
            <View style={styles.resultsShadow}>
              <View style={styles.resultsCard}>
                {searchResults.map((r, i) => (
                  <Pressable
                    key={`${r.center[0]},${r.center[1]},${i}`}
                    onPress={() => selectResult(r)}
                    style={[styles.resultRow, i > 0 && styles.resultDivided]}
                    testID={`address-result-${i}`}
                  >
                    <Text style={styles.resultText} numberOfLines={2}>
                      {r.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>
      )}

      {/* Too many points, in the search slot (the search is gone by then). */}
      {overWarn && !closed && (
        <View
          style={[styles.searchWrap, { top: insets.top + 8 + PILL_HEIGHT + 8 }]}
          pointerEvents="none"
        >
          <View style={styles.noteCard}>
            <Text style={styles.noteText}>That is a lot of points. Most lawns need fewer.</Text>
          </View>
        </View>
      )}

      <View style={[styles.bar, chrome.dimmed && styles.barDimmed]} testID="draw-bar">
        {chrome.slots.map((slotSpec) => (
          <BarSlot
            key={slotSpec.action}
            slot={slotSpec}
            dimmed={chrome.dimmed}
            onPress={slotActions[slotSpec.action]}
          />
        ))}
      </View>
    </View>
  );
}

const PILL_HEIGHT = 38;

/** The map ornaments' bottom edge: 8 pt above the floating bar's top. */
export const MAP_ORNAMENT_BOTTOM = TAB_BAR_BOTTOM_GAP + TAB_BAR_HEIGHT + spacing.sm;
export const MAP_LOGO_POSITION = { bottom: MAP_ORNAMENT_BOTTOM, left: TAB_BAR_INSET };
export const MAP_ATTRIBUTION_POSITION = { bottom: MAP_ORNAMENT_BOTTOM, right: TAB_BAR_INSET };

/** The white Cancel pill, top left. */
function CancelPill({ top, onPress }: { top: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      style={({ pressed }) => [styles.cancelPill, { top }, pressed && styles.pressed]}
    >
      <Text style={styles.cancelText}>Cancel</Text>
    </Pressable>
  );
}

/** One capsule in the bottom bar, styled by its slot (drawChrome). */
function BarSlot({
  slot,
  dimmed,
  onPress,
}: {
  slot: ChromeSlot;
  dimmed: boolean;
  onPress: () => void;
}) {
  const primary = slot.style === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={slot.disabled}
      accessibilityRole={slot.toggle ? 'switch' : 'button'}
      accessibilityState={
        slot.toggle
          ? { checked: slot.checked, disabled: slot.disabled }
          : { disabled: slot.disabled }
      }
      accessibilityLabel={slot.label}
      testID={
        slot.action === 'done'
          ? 'done-lawn'
          : slot.action === 'save'
            ? 'save-lawn'
            : `draw-${slot.action}`
      }
      style={({ pressed }) => [
        styles.slot,
        primary && styles.slotPrimary,
        slot.style === 'on' && styles.slotOn,
        pressed && !slot.disabled && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.slotText,
          primary && styles.slotTextPrimary,
          slot.style === 'on' && styles.slotTextOn,
          slot.disabled && !dimmed && slot.style === 'plain' && styles.slotTextDisabled,
        ]}
        numberOfLines={1}
      >
        {slot.label}
      </Text>
    </Pressable>
  );
}

/**
 * A draggable vertex handle rendered at a map coordinate via MarkerView (whose
 * children receive touches, unlike PointAnnotation). The PanResponder is built
 * once and reads live draw-mode / callbacks through refs so it never goes
 * stale. A press that barely moves is treated as a tap (used to close the ring
 * on the first vertex); anything with movement drags the vertex.
 *
 * onDragStart fires on touch-down to freeze the map pan BEFORE any movement,
 * pre-empting the native pan recognizer instead of racing it. onDragEnd fires
 * on both release and terminate so the map pan is always restored — a drag lost
 * to the system must never leave the map frozen.
 */
function VertexHandle({
  index,
  coordinate,
  isFirst,
  drawModeRef,
  draggingRef,
  onDrag,
  onTap,
  onDragStart,
  onDragEnd,
}: {
  index: number;
  coordinate: Position;
  isFirst: boolean;
  drawModeRef: React.MutableRefObject<boolean>;
  draggingRef: React.MutableRefObject<boolean>;
  onDrag: (index: number, pageX: number, pageY: number) => void;
  onTap: (index: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const moved = useRef(false);
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => drawModeRef.current && !draggingRef.current,
      onMoveShouldSetPanResponder: () => drawModeRef.current && !draggingRef.current,
      // A second finger on another handle never takes over a drag in progress.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        moved.current = false;
        onDragStart();
      },
      onPanResponderMove: (_e, g) => {
        if (Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2) moved.current = true;
        onDrag(index, g.moveX, g.moveY);
      },
      onPanResponderRelease: () => {
        onDragEnd();
        if (!moved.current) onTap(index);
      },
      onPanResponderTerminate: () => {
        // Gesture taken over/interrupted (system, another responder): restore
        // the map pan so it can never stay frozen.
        onDragEnd();
      },
    }),
  ).current;

  return (
    <MarkerView coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
      <View {...responder.panHandlers} style={styles.handleHit} hitSlop={12}>
        <View style={[styles.handle, isFirst && styles.firstHandle]} />
      </View>
    </MarkerView>
  );
}

/**
 * A handle at the middle of edge `edge` of a closed ring. Touch-down freezes the map pan; the
 * first movement past 2 px adds the middle as a new point (index edge + 1) and every move
 * drags that point. A tap without movement adds nothing. VoiceOver's activate adds the point
 * where it is. Like VertexHandle, the PanResponder is built once: `edge` never changes for a
 * mounted handle (the key holds it) and the callbacks are stable.
 */
function MidpointHandle({
  edge,
  edgeCount,
  coordinate,
  hidden,
  draggingRef,
  onInsert,
  onDrag,
  onDragStart,
  onDragEnd,
}: {
  edge: number;
  edgeCount: number;
  coordinate: Position;
  hidden: boolean;
  draggingRef: React.MutableRefObject<boolean>;
  onInsert: (edge: number) => void;
  onDrag: (index: number, pageX: number, pageY: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const inserted = useRef(false);
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !draggingRef.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        inserted.current = false;
        onDragStart();
      },
      onPanResponderMove: (_e, g) => {
        if (!inserted.current) {
          if (Math.abs(g.dx) <= 2 && Math.abs(g.dy) <= 2) return;
          inserted.current = true;
          onInsert(edge);
        }
        onDrag(edge + 1, g.moveX, g.moveY);
      },
      onPanResponderRelease: () => onDragEnd(),
      onPanResponderTerminate: () => onDragEnd(),
    }),
  ).current;

  return (
    <MarkerView coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} allowOverlap>
      <View
        {...responder.panHandlers}
        style={[styles.midHit, hidden && styles.midHidden]}
        hitSlop={4}
        accessible
        accessibilityElementsHidden={hidden}
        accessibilityRole="button"
        accessibilityLabel={`Add a point between points ${edge + 1} and ${((edge + 1) % edgeCount) + 1}`}
        onAccessibilityTap={() => onInsert(edge)}
        testID={`midpoint-${edge}`}
      >
        <View style={styles.midHandle} />
      </View>
    </MarkerView>
  );
}

const styles = StyleSheet.create({
  // Black backdrop behind the satellite map (intentionally not the app ground —
  // this is a full-bleed map screen, the ground never shows). No black token in
  // the palette.
  container: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  map: { flex: 1 },
  handleHit: { padding: 10 }, // touch-target geometry, not spacing scale
  handle: {
    // Vertex dot geometry (18px circle) — positional, not spacing tokens.
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.mapChrome,
    borderWidth: 3,
    borderColor: ACCENT,
  },
  firstHandle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ACCENT,
    borderColor: colors.mapChrome,
  },
  // Touch target 36 (12 + 2 x 8 + 2 x 4 slop), smaller than a vertex's on purpose: it
  // overlaps a vertex's target (radius 31) only on an edge shorter than about 100 pt.
  midHit: { padding: 8 },
  midHidden: { opacity: 0 },
  midHandle: {
    // Smaller and lighter than a vertex so the two never read as the same thing.
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.mapChrome,
    borderWidth: 2,
    borderColor: ACCENT,
    opacity: 0.8,
  },
  pressed: { opacity: 0.7 },
  cancelPill: {
    position: 'absolute',
    left: 12,
    height: PILL_HEIGHT,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    justifyContent: 'center',
    backgroundColor: colors.mapChrome,
    ...shadows.tabBar,
  },
  cancelText: {
    color: colors.ink,
    fontSize: typography.bodySmall,
    fontWeight: '600',
  },
  statusPill: {
    position: 'absolute',
    right: 12,
    maxWidth: 240,
    height: PILL_HEIGHT,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.mapChrome,
    ...shadows.tabBar,
  },
  statusLead: {
    flexShrink: 0,
    color: colors.ink,
    fontSize: typography.bodySmall,
    fontWeight: '700',
  },
  statusDetail: {
    flexShrink: 1,
    color: colors.textSecondary,
    fontSize: typography.drawStatusDetail,
  },
  searchWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    gap: spacing.sm,
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.mapChrome,
    ...shadows.tabBar,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: typography.bodySmall,
    color: colors.ink,
  },
  noteCard: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.mapChrome,
    ...shadows.tabBar,
  },
  noteText: {
    fontSize: typography.mapNote,
    color: colors.ink,
    textAlign: 'center',
  },
  resultsShadow: {
    borderRadius: radii.lg,
    backgroundColor: colors.mapChrome,
    ...shadows.tabBar,
  },
  resultsCard: {
    borderRadius: radii.lg,
    backgroundColor: colors.mapChrome,
    overflow: 'hidden',
  },
  resultRow: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  resultDivided: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },
  resultText: {
    fontSize: typography.bodySmall,
    color: colors.ink,
  },
  // The tab bar's box, from the same constants, so the bar sits exactly where
  // the tab bar sat on the Lawn tab the user came from.
  bar: {
    position: 'absolute',
    left: TAB_BAR_INSET,
    right: TAB_BAR_INSET,
    bottom: TAB_BAR_BOTTOM_GAP,
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.mapChrome,
    ...shadows.tabBar,
  },
  barDimmed: { opacity: 0.6 },
  slot: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotPrimary: {
    height: 46,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.primary,
  },
  slotOn: { backgroundColor: colors.primaryTint },
  slotText: {
    fontSize: typography.bodySmall,
    fontWeight: '600',
    color: colors.ink,
  },
  slotTextPrimary: { color: colors.textOnColor },
  slotTextOn: { color: colors.primary },
  slotTextDisabled: { color: colors.textMuted },
});
