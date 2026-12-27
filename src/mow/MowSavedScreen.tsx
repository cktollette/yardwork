import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import Pill from '../components/Pill';
import StatRow from '../components/StatRow';
import StreakRing from '../components/StreakRing';
import { useAsyncResource } from '../components/useAsyncResource';
import {
  dismissThirdMowPrompt,
  hasLawn,
  isThirdMowPromptDismissed,
  shouldPromptAfterMow,
} from '../lawn/prompts';
import ShareCardModal from '../share/ShareCardModal';
import {
  askForRating,
  RATING_ASK_DELAY_MS,
  ratingService,
  readRatingAsked,
  savedMowCount,
  shouldAskForRating,
} from '../rating';
import { buildShareCardModel, type ShareCardModel } from '../share/shareCardModel';
import { colors, spacing, typography } from '../theme';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import { isSeasonOpener } from './seasonOpener';
import { buildMowSavedModel } from './mowSavedModel';
import type { RootStackScreenProps } from './navigation';

type Props = RootStackScreenProps<'MowSaved'>;

/**
 * Weather and activity attach in the background after the save, so the first
 * read usually predates them. One delayed re-read picks up a fast attach.
 */
const LATE_ATTACH_RELOAD_MS = 4000;

/** The celebration ring: 156 across, band scaled from Home's 68 / 6. */
const RING_SIZE = 156;
const RING_BAND = 14;

/**
 * Shown once after a successful save, in place of the Save form. One hero (the
 * streak ring), one filled button (Share mow), and Done, which leaves for the
 * Log tab. All reads go through the repositories; the numbers come from the
 * pure buildMowSavedModel.
 */
export default function MowSavedScreen({ navigation, route }: Props) {
  const { mowId } = route.params;
  const insets = useSafeAreaInsets();
  const [shareModel, setShareModel] = useState<ShareCardModel | null>(null);
  // Done awaits a flag write when the nudge is due; a second tap must not
  // stack a second alert or a second pop.
  const leavingRef = useRef(false);
  // The rating ask is decided once per visit, on the first good read.
  const ratingDecided = useRef(false);
  const ratingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Set on the Share tap, before the re-read that opens the sheet.
  const sharing = useRef(false);

  const { status, data, reload } = useAsyncResource(async () => {
    const [mows, property, nudgeDismissed, ratingAsked] = await Promise.all([
      mowRepository.listMows(),
      propertyRepository.getOrCreateDefault(),
      isThirdMowPromptDismissed(),
      readRatingAsked(),
    ]);
    const mow = mows.find((m) => m.id === mowId);
    // The mow was just written, so a miss is a failed read, not an empty state.
    if (!mow) throw new Error(`saved mow ${mowId} not found`);
    return { mow, mows, property, nudgeDismissed, ratingAsked };
  });

  useEffect(() => {
    const id = setTimeout(reload, LATE_ATTACH_RELOAD_MS);
    return () => clearTimeout(id);
  }, [reload]);

  // Apple's rating prompt (item 24): once, after the third saved mow, a beat
  // after the celebration shows. Never after a failed read, never over the
  // share sheet, never on the way out; skipped then, it stays due.
  useEffect(() => {
    if (ratingDecided.current) return;
    // A failed read on this visit rules the ask out, even after a good Retry.
    if (status === 'error') {
      ratingDecided.current = true;
      return;
    }
    if (status !== 'success' || data === null) return;
    ratingDecided.current = true;
    if (!shouldAskForRating({ mowCount: savedMowCount(data.mows), asked: data.ratingAsked })) {
      return;
    }
    // Held in a ref: the late-attach reload changes `data`, and must not cancel it.
    const free = () => !sharing.current && !leavingRef.current;
    ratingTimer.current = setTimeout(() => {
      ratingTimer.current = null;
      if (free()) void askForRating(ratingService, Date.now(), free);
    }, RATING_ASK_DELAY_MS);
  }, [status, data]);
  useEffect(
    () => () => {
      if (ratingTimer.current) clearTimeout(ratingTimer.current);
    },
    [],
  );

  // The share card shows the temp, which attaches after the save: re-read at
  // the moment of sharing instead of trusting the on-mount read. A failed
  // re-read falls back to what is on screen (logged, never thrown).
  const handleShare = useCallback(async () => {
    if (data === null) return;
    sharing.current = true;
    let { mow, mows } = data;
    try {
      const fresh = await mowRepository.listMows();
      const freshMow = fresh.find((m) => m.id === mowId);
      if (freshMow) {
        mow = freshMow;
        mows = fresh;
      }
    } catch (e) {
      if (__DEV__) console.warn(`[mow-saved] share re-read failed, using held data: ${String(e)}`);
    }
    setShareModel(
      buildShareCardModel(mow, data.property.zones, {
        seasonOpener: isSeasonOpener(mow, mows, Date.now()),
      }),
    );
  }, [data, mowId]);

  // popTo, not navigate: navigate would push a SECOND Tabs route.
  const goToLog = useCallback(
    () => navigation.popTo('Tabs', { screen: 'Log' }),
    [navigation],
  );

  const handleDone = useCallback(async () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    // Once they've logged a few mows but still have no lawn, nudge them once
    // to trace it (unlocks area and efficiency stats). It fires here, on the
    // way out, never on top of the celebration. Skippable, shown at most once:
    // dismissing it means it never returns. With the read failed there is
    // nothing to decide on, so Done simply leaves (the nudge stays due).
    if (
      data !== null &&
      shouldPromptAfterMow({
        mowCount: data.mows.length,
        hasBoundary: hasLawn(data.property.zones),
        dismissed: data.nudgeDismissed,
      })
    ) {
      const { property } = data;
      await dismissThirdMowPrompt();
      Alert.alert(
        'Trace your lawn?',
        'Trace your lawn once to unlock area and efficiency stats.',
        [
          { text: 'Not now', style: 'cancel', onPress: goToLog },
          {
            text: 'Trace lawn',
            onPress: () =>
              navigation.replace('LawnDraw', { propertyId: property.id, mode: 'create' }),
          },
        ],
      );
      return;
    }
    goToLog();
  }, [data, goToLog, navigation]);

  const frame = {
    paddingTop: insets.top + spacing.lg,
    paddingBottom: insets.bottom + spacing.lg,
  };

  // A rejected read still needs a way out: the mow is saved either way.
  if (status === 'error') {
    return (
      <View style={[styles.screen, frame, styles.side]}>
        <ErrorState onRetry={reload} />
        <Button label="Done" variant="text" fullWidth onPress={() => void handleDone()} />
      </View>
    );
  }
  // First read in flight: the bare ground, not a flash of half a celebration.
  if (data === null) return <View style={styles.screen} />;

  const { mow, mows, property } = data;
  const model = buildMowSavedModel(mow, mows, property.zones, Date.now());

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, frame]}
        alwaysBounceVertical={false}
      >
        <View style={styles.celebration}>
          <StreakRing
            value={model.streak}
            size={RING_SIZE}
            band={RING_BAND}
            full={model.ringFull}
          />
          <Eyebrow style={styles.ringLabel}>{model.ringLabel}</Eyebrow>
          <Text style={styles.title}>{model.title}</Text>
          <Text style={styles.line}>{model.line}</Text>
          {model.bestPaceLabel !== null && (
            <Pill label={model.bestPaceLabel} tone="positive" style={styles.pill} />
          )}
        </View>

        <Card>
          <StatRow cells={model.cells} />
        </Card>

        <View style={styles.actions}>
          <Button
            label={model.shareLabel}
            variant="primary"
            fullWidth
            onPress={() => void handleShare()}
          />
          <Button label="Done" variant="text" fullWidth onPress={() => void handleDone()} />
        </View>
      </ScrollView>
      {shareModel && (
        <ShareCardModal
          model={shareModel}
          onClose={() => {
            sharing.current = false;
            setShareModel(null);
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  side: { paddingHorizontal: spacing.lg },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    gap: spacing.xl,
  },
  celebration: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  ringLabel: { marginTop: spacing.md },
  title: {
    fontSize: typography.celebrationTitle,
    fontWeight: '700',
    color: colors.ink,
    marginTop: spacing.xl,
  },
  line: {
    fontSize: typography.body,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  pill: { alignSelf: 'center', marginTop: spacing.lg },
  actions: { gap: spacing.xs },
});
