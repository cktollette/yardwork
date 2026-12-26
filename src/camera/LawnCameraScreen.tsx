import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CameraView } from 'expo-camera';
import { File } from 'expo-file-system';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, spacing, typography } from '../theme';
import type { CameraSlot, ReferencePhoto } from './referencePhoto';

/**
 * Klippa's camera (D-124, docs/design/camera-overlay.md section 3): the back
 * camera at 1x in a 3:4 portrait box, the reference photo over it at 35
 * percent (a view over the preview, never part of the capture), a Ghost
 * toggle, the shutter, then a review step with `Retake` and `Use photo`.
 * Close at any time answers undefined and keeps nothing.
 */

export const GHOST_OPACITY = 0.35;
const SHUTTER_RING = 72;
const SHUTTER_DISC = 60;
const SHUTTER_BORDER = 4;
const CONTROL_HEIGHT = 36;
const CLOSE_GLYPH = 24;
const CLOSE_HIT = 44;
const CAPTION_WIDTH = 280;

const SLOT_LABEL: Record<CameraSlot, string> = { before: 'Before', after: 'After' };

export const FIRST_RUN_CAPTION =
  'Shoot from a spot you can find again. ' +
  'Next time, Klippa shows this photo faintly so you can line up.';

export function cameraCaption(reference: ReferencePhoto | null): string {
  if (reference === null) return FIRST_RUN_CAPTION;
  return reference.source === 'before'
    ? 'Line up with your Before photo.'
    : 'Line up with your last photo.';
}

function CloseGlyph() {
  return (
    <Svg
      width={CLOSE_GLYPH}
      height={CLOSE_GLYPH}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M5 5l14 14M19 5L5 19"
        fill="none"
        stroke={colors.textOnColor}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function discard(uri: string | null): void {
  if (!uri) return;
  try {
    new File(uri).delete();
  } catch {
    // Already gone: nothing to keep or clean up.
  }
}

type Props = {
  slot: CameraSlot;
  reference: ReferencePhoto | null;
  /** The captured temp URI, or undefined when closed. */
  onDone: (uri: string | undefined) => void;
  /** The camera could not start: the host closes and says so once it is gone. */
  onFailed: () => void;
};

export default function LawnCameraScreen({ slot, reference, onDone, onFailed }: Props) {
  const camera = useRef<CameraView>(null);
  const [captured, setCaptured] = useState<string | null>(null);
  const [ghostOn, setGhostOn] = useState(reference !== null);
  const [capturing, setCapturing] = useState(false);
  // A failed start answers once, even if the camera reports it twice.
  const failed = useRef(false);
  // A ref, not state: two taps in one frame must not both capture.
  const shooting = useRef(false);
  // Set once the screen has answered or gone, so a late capture is discarded.
  const closed = useRef(false);
  useEffect(
    () => () => {
      closed.current = true;
    },
    [],
  );
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const viewfinderHeight = (width * 4) / 3;

  const close = () => {
    closed.current = true;
    discard(captured);
    onDone(undefined);
  };

  const onMountError = () => {
    if (failed.current) return;
    failed.current = true;
    closed.current = true;
    if (__DEV__) console.warn('[camera] the camera failed to start');
    onFailed();
  };

  const shoot = async () => {
    if (shooting.current || captured || !camera.current) return;
    shooting.current = true;
    setCapturing(true);
    try {
      // Full quality: the PhotoStore downscales and re-encodes after (D-057).
      const picture = await camera.current.takePictureAsync({
        quality: 1,
        exif: false,
        skipProcessing: false,
      });
      if (!picture?.uri) throw new Error('no picture');
      if (closed.current) {
        // Closed while the capture ran: keep nothing.
        discard(picture.uri);
        return;
      }
      setCaptured(picture.uri);
    } catch (e) {
      if (closed.current) return;
      if (__DEV__) console.warn(`[camera] capture failed: ${String(e)}`);
      Alert.alert('Could not take the photo', 'Please try again.');
    } finally {
      shooting.current = false;
      if (!closed.current) setCapturing(false);
    }
  };

  const retake = () => {
    discard(captured);
    setCaptured(null);
  };

  const showGhost = reference !== null && ghostOn && captured === null;

  return (
    <View style={styles.screen} testID="lawn-camera">
      <StatusBar style="light" />
      <View style={styles.middle}>
        <View style={{ width, height: viewfinderHeight }} testID="camera-viewfinder">
          {captured === null ? (
            <CameraView
              ref={camera}
              style={StyleSheet.absoluteFill}
              facing="back"
              zoom={0}
              flash="off"
              mode="picture"
              onMountError={onMountError}
              testID="camera-preview"
            />
          ) : (
            <Image
              source={{ uri: captured }}
              resizeMode="cover"
              style={StyleSheet.absoluteFill}
              testID="camera-frozen"
            />
          )}
          {showGhost && (
            <View
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Image
                source={{ uri: reference.uri }}
                resizeMode="cover"
                style={[StyleSheet.absoluteFill, { opacity: GHOST_OPACITY }]}
                testID="camera-ghost"
              />
            </View>
          )}
        </View>
        <Text style={[styles.caption, { top: (height + viewfinderHeight) / 2 + spacing.md }]}>
          {cameraCaption(reference)}
        </Text>
      </View>

      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close camera"
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          testID="camera-close"
        >
          <CloseGlyph />
        </Pressable>
        <Text style={styles.slot}>{SLOT_LABEL[slot]}</Text>
      </View>

      <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.xl }]}>
        {captured === null ? (
          <>
            {reference !== null && (
              <Pressable
                onPress={() => setGhostOn((on) => !on)}
                accessibilityRole="switch"
                accessibilityLabel="Show last photo"
                accessibilityState={{ checked: ghostOn }}
                style={[styles.toggle, ghostOn ? styles.toggleOn : styles.toggleOff]}
                testID="camera-ghost-toggle"
              >
                <Text style={[styles.controlText, ghostOn && styles.controlTextOn]}>Ghost</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => void shoot()}
              disabled={capturing}
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              style={styles.shutter}
              testID="camera-shutter"
            >
              {({ pressed }) => (
                <View style={[styles.shutterDisc, pressed && styles.shutterDiscPressed]} />
              )}
            </Pressable>
          </>
        ) : (
          <View style={styles.review}>
            <Pressable
              onPress={retake}
              accessibilityRole="button"
              style={({ pressed }) => [styles.retake, pressed && styles.pressed]}
              testID="camera-retake"
            >
              <Text style={styles.controlText}>Retake</Text>
            </Pressable>
            <Pressable
              onPress={() => {
              closed.current = true;
              onDone(captured);
            }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.use, pressed && styles.pressed]}
              testID="camera-use"
            >
              <Text style={[styles.controlText, styles.controlTextOn]}>Use photo</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  middle: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  // Under the viewfinder, which alone is centered on the screen.
  caption: {
    position: 'absolute',
    width: CAPTION_WIDTH,
    textAlign: 'center',
    fontSize: typography.bodySmall,
    color: colors.onPhotoSecondary,
  },
  topBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  close: {
    width: CLOSE_HIT,
    height: CLOSE_HIT,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  slot: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.textOnColor },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: SHUTTER_RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: {
    width: SHUTTER_RING,
    height: SHUTTER_RING,
    borderRadius: SHUTTER_RING / 2,
    borderWidth: SHUTTER_BORDER,
    borderColor: colors.textOnColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterDisc: {
    width: SHUTTER_DISC,
    height: SHUTTER_DISC,
    borderRadius: SHUTTER_DISC / 2,
    backgroundColor: colors.textOnColor,
  },
  shutterDiscPressed: { transform: [{ scale: 0.9 }] },
  toggle: {
    position: 'absolute',
    left: spacing.xl,
    height: CONTROL_HEIGHT,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: colors.greenLight, borderColor: colors.greenLight },
  toggleOff: { backgroundColor: 'transparent', borderColor: colors.cameraControlEdge },
  controlText: {
    fontSize: typography.bodySmall,
    fontWeight: '600',
    color: colors.textOnColor,
  },
  controlTextOn: { color: colors.ink },
  review: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  retake: { height: CONTROL_HEIGHT, paddingHorizontal: spacing.lg, justifyContent: 'center' },
  use: {
    height: CONTROL_HEIGHT,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.greenLight,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});
