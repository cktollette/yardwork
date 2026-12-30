import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { analytics } from '../analytics';
import Button from '../components/Button';
import Card from '../components/Card';
import Chip from '../components/Chip';
import Eyebrow from '../components/Eyebrow';
import { GRASS_TYPES } from '../lawn/grassTypes';
import { dismissOnboarding } from '../lawn/prompts';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import type { Property } from '../mow/models';
import type { RootStackParamList } from '../mow/navigation';
import { newPastMowDraft } from '../mow/pastMow';
import { USDA_ZONES } from '../profile/location';
import { readAskedYear, reminderService, writeAskedYear } from '../reminder';
import type { NotificationPermission } from '../reminder/seasonRow';
import { formatMowDay } from '../mow/format';
import { colors, spacing, typography } from '../theme';
import { firstRunSteps, type FirstRunStep } from './gate';
import { writeFirstRunRecord, type FirstRunGoal } from './firstRunStore';
import {
  lawnSummary,
  reminderLine,
  resultCardOrder,
  resultHeader,
  windowSummary,
} from './result';

type Props = NativeStackScreenProps<RootStackParamList, 'FirstRun'>;

export const ZONE_FINDER_URL = 'https://planthardiness.ars.usda.gov/';
/** The step 1 check is seen before the flow moves on. */
export const GOAL_ADVANCE_MS = 200;

const GOALS: { value: FirstRunGoal; title: string; subtitle: string }[] = [
  { value: 'schedule', title: 'Mow on a steady schedule', subtitle: 'Know when the next cut is due' },
  { value: 'weeds', title: 'Get ahead of weeds', subtitle: 'Put pre-emergent down on time' },
  { value: 'numbers', title: 'See my numbers', subtitle: 'Time, square feet, streaks' },
  { value: 'healthy', title: 'Keep the lawn healthy', subtitle: 'Mow at the right height' },
];

const STEP_COPY: Record<FirstRunStep, { title: string; subtitle: string }> = {
  goal: {
    title: 'What do you want from your lawn?',
    subtitle: 'Pick one. You can change your mind later.',
  },
  zone: {
    title: "What's your hardiness zone?",
    subtitle: 'It sets your pre-emergent window. Most of North Texas is 8a or 8b.',
  },
  grass: {
    title: 'What grass do you have?',
    subtitle: 'It tunes when Klippa says your next mow is due.',
  },
  trace: {
    title: 'Trace your lawn',
    subtitle: 'Tap the corners on the satellite map. Takes about a minute.',
  },
};

function devWarn(message: string): void {
  if (__DEV__) console.warn(`[first-run] ${message}`);
}

/**
 * Put `grass` on every zone of `property` that has none. True when every
 * write landed; on a failure the type stays pending for the next zone.
 */
async function placeGrass(property: Property, grass: string): Promise<boolean> {
  let placed = true;
  for (const z of property.zones) {
    if (z.grassType) continue;
    try {
      await propertyRepository.updateZone(property.id, z.id, { grassType: grass });
    } catch (e) {
      placed = false;
      devWarn(`could not set the grass type on a zone: ${String(e)}`);
    }
  }
  return placed;
}

/**
 * The first-run flow (D-129, docs/design/first-run.md): up to four skippable
 * steps (goal, hardiness zone, grass type, lawn trace) and a result that needs
 * no mow. Shown once, full screen, over the tabs. The steps are fixed when the
 * screen opens: a step whose answer already exists is left out, and the
 * progress bar counts only the steps shown.
 */
export default function FirstRunScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [property, setProperty] = useState<Property | null>(null);
  const [steps, setSteps] = useState<FirstRunStep[] | null>(null);
  const [index, setIndex] = useState(0);
  // `Choose zone` on the result opens the zone step on its own, then returns.
  const [zoneFromResult, setZoneFromResult] = useState(false);
  const [goal, setGoal] = useState<FirstRunGoal | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [grass, setGrass] = useState<string | null>(null);
  const [savingZone, setSavingZone] = useState(false);
  const [savingGrass, setSavingGrass] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  const [askedYear, setAskedYear] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);

  // Read inside callbacks and the unmount cleanup, which outlive renders.
  const answers = useRef({
    goal: null as FirstRunGoal | null,
    grass: null as string | null,
    zoneSet: false,
    traced: false,
    // The grass went onto zones that already existed (no trace step shown).
    grassPlaced: false,
    skipped: new Set<FirstRunStep>(),
  });
  const zoneIdsBeforeTrace = useRef<Set<string> | null>(null);
  const logging = useRef(false);
  const finished = useRef(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepsRef = useRef<FirstRunStep[] | null>(null);
  stepsRef.current = steps;

  const loadProperty = useCallback(async (): Promise<Property | null> => {
    try {
      const p = await propertyRepository.getOrCreateDefault();
      setProperty(p);
      return p;
    } catch (e) {
      devWarn(`could not read the property: ${String(e)}`);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const p = await loadProperty();
      if (!active) return;
      // With no property read, ask everything: each answer still saves on its own.
      setSteps(firstRunSteps(p ?? { zones: [] }));
    })();
    Promise.all([reminderService.getPermission(), readAskedYear()])
      .then(([perm, year]) => {
        if (!active) return;
        setPermission(perm);
        setAskedYear(year);
      })
      .catch((e: unknown) => devWarn(`could not read the reminder state: ${String(e)}`));
    return () => {
      active = false;
    };
  }, [loadProperty]);

  /** Write the record and the old flag, and send the one event. Runs once. */
  const finish = useCallback((loggedPastMow: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const a = answers.current;
    const shown = stepsRef.current ?? [];
    const outcome = shown.length > 0 && shown.every((s) => a.skipped.has(s)) ? 'skipped' : 'done';
    const pendingGrassType = a.grass !== null && !a.traced && !a.grassPlaced ? a.grass : undefined;
    void writeFirstRunRecord({
      finishedAt: Date.now(),
      outcome,
      ...(a.goal ? { goal: a.goal } : {}),
      ...(pendingGrassType ? { pendingGrassType } : {}),
    });
    void dismissOnboarding();
    analytics.track({
      name: 'first_run_finished',
      properties: {
        goal: a.goal ?? 'none',
        zone_set: a.zoneSet,
        grass_set: a.grass !== null,
        traced: a.traced,
        logged_past_mow: loggedPastMow,
      },
    });
  }, []);

  // `Log your last mow` saves through Save mow, whose Done pops back to the
  // tabs past this screen: closing it that way finishes the flow.
  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      finish(logging.current);
    },
    [finish],
  );

  // Back from lawn drawing (or a cancelled Save mow): re-read the lawn.
  useEffect(() => {
    return navigation.addListener('focus', () => {
      // Back here after Log your last mow: Mow saved can hand off to lawn
      // drawing, which returns here. A stored mow means it was saved.
      if (logging.current) {
        logging.current = false;
        void (async () => {
          try {
            if ((await mowRepository.listMows()).length === 0) return;
          } catch (e) {
            devWarn(`could not read the log: ${String(e)}`);
            return;
          }
          // Mow saved may have traced a lawn: the chosen grass goes on it now.
          const a = answers.current;
          if (a.grass !== null && !a.traced && !a.grassPlaced) {
            const p = await loadProperty();
            if (p !== null && p.zones.length > 0) {
              a.grassPlaced = await placeGrass(p, a.grass);
            }
          }
          finish(true);
          navigation.goBack();
        })();
      }
      const before = zoneIdsBeforeTrace.current;
      if (before === null) return;
      zoneIdsBeforeTrace.current = null;
      void (async () => {
        const p = await loadProperty();
        if (p === null) return;
        const added = p.zones.filter((z) => !before.has(z.id));
        if (added.length === 0) return; // backed out: the step stays
        answers.current.traced = true;
        const chosen = answers.current.grass;
        if (chosen !== null) {
          let latest = p;
          for (const z of added) {
            if (z.grassType) continue;
            try {
              latest = await propertyRepository.updateZone(p.id, z.id, { grassType: chosen });
            } catch (e) {
              devWarn(`could not set the grass type on a new zone: ${String(e)}`);
            }
          }
          setProperty(latest);
        }
        setIndex((i) => {
          const shown = stepsRef.current ?? [];
          return shown[i] === 'trace' ? i + 1 : i;
        });
      })();
    });
  }, [navigation, loadProperty, finish]);

  if (steps === null) return <View style={styles.screen} />;

  const atResult = index >= steps.length && !zoneFromResult;
  const step: FirstRunStep | null = zoneFromResult ? 'zone' : (steps[index] ?? null);

  const next = () => {
    if (zoneFromResult) setZoneFromResult(false);
    else setIndex((i) => i + 1);
  };
  const back = () => {
    if (zoneFromResult) setZoneFromResult(false);
    else setIndex((i) => Math.max(0, i - 1));
  };
  const skip = () => {
    if (step === null) return;
    if (!zoneFromResult) answers.current.skipped.add(step);
    // Skip means no answer for this step, even one tapped earlier.
    if (step === 'goal') {
      answers.current.goal = null;
      setGoal(null);
    } else if (step === 'grass' && !answers.current.grassPlaced) {
      // Grass already written to the zones stays the answer.
      answers.current.grass = null;
      setGrass(null);
    }
    if (step === 'goal' && advanceTimer.current) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
    next();
  };

  const pickGoal = (value: FirstRunGoal) => {
    if (advanceTimer.current) return;
    setGoal(value);
    answers.current.goal = value;
    answers.current.skipped.delete('goal');
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null;
      next();
    }, GOAL_ADVANCE_MS);
  };

  const saveZone = async () => {
    if (zone === null || savingZone) return;
    setSavingZone(true);
    try {
      const p = property ?? (await propertyRepository.getOrCreateDefault());
      const saved = await propertyRepository.updateLocation(p.id, { hardinessZone: zone });
      setProperty(saved);
      answers.current.zoneSet = true;
      answers.current.skipped.delete('zone');
      next();
    } catch (e) {
      devWarn(`could not save the zone: ${String(e)}`);
      Alert.alert('Could not save your zone', 'Please try again.');
    } finally {
      setSavingZone(false);
    }
  };

  const continueGrass = async () => {
    if (grass === null || savingGrass) return;
    setSavingGrass(true);
    answers.current.grass = grass;
    answers.current.skipped.delete('grass');
    // Already traced (no trace step): the grass goes on the zones that exist.
    if (!steps.includes('trace') && property !== null) {
      answers.current.grassPlaced = await placeGrass(property, grass);
      await loadProperty();
    }
    setSavingGrass(false);
    next();
  };

  const openTrace = async () => {
    const p = property ?? (await loadProperty());
    if (p === null) {
      Alert.alert('Could not open lawn drawing', 'Please try again.');
      return;
    }
    zoneIdsBeforeTrace.current = new Set(p.zones.map((z) => z.id));
    navigation.navigate('LawnDraw', { propertyId: p.id, mode: 'create', from: 'first_run' });
  };

  const openZoneFinder = () => {
    Linking.openURL(ZONE_FINDER_URL).catch((e: unknown) =>
      devWarn(`could not open the zone finder: ${String(e)}`),
    );
  };

  const askReminder = async () => {
    if (asking) return;
    setAsking(true);
    try {
      const answer = await reminderService.requestPermission();
      if (answer !== 'undetermined') {
        const year = new Date(Date.now()).getFullYear();
        await writeAskedYear(year);
        setAskedYear(year);
      }
      setPermission(answer);
    } catch (e) {
      devWarn(`reminder ask failed: ${String(e)}`);
      Alert.alert('Could not set the reminder', 'Try again in a moment.');
    } finally {
      setAsking(false);
    }
  };

  const logLastMow = () => {
    logging.current = true;
    navigation.navigate('SaveMow', { draft: newPastMowDraft(Date.now()), manual: true });
  };

  const goToKlippa = () => {
    finish(false);
    navigation.goBack();
  };

  const bottomPad = insets.bottom + spacing.lg;

  if (atResult) {
    const now = Date.now();
    const zones = property?.zones ?? [];
    const lawn = lawnSummary(zones);
    const win = windowSummary(property?.hardinessZone, now);
    const line = reminderLine(permission, askedYear, now);
    const header = resultHeader(goal, lawn, win, now);
    const cards = resultCardOrder(goal).map((card) =>
      card === 'lawn' ? (
        <Card key="lawn" style={styles.resultCard}>
          <Eyebrow>YOUR LAWN</Eyebrow>
          {lawn.kind === 'traced' ? (
            <>
              <View style={styles.totalRow}>
                <Text style={styles.total} testID="first-run-lawn-total">
                  {lawn.total}
                </Text>
                <Text style={styles.totalUnit}> sq ft</Text>
              </View>
              <Text style={styles.detail}>{lawn.detail}</Text>
            </>
          ) : (
            <>
              <Text style={[styles.total, styles.muted]}>--</Text>
              <TextLink label="Trace your lawn" onPress={() => void openTrace()} />
            </>
          )}
        </Card>
      ) : (
        <Card key="window" style={styles.resultCard}>
          <Eyebrow>PRE-EMERGENT WINDOW</Eyebrow>
          {win.kind === 'window' ? (
            <>
              <Text style={styles.windowTitle}>{win.title}</Text>
              <Text style={styles.detail}>{win.detail}</Text>
              {line === 'ask' ? (
                <TextLink
                  label="Remind me when it opens"
                  onPress={() => void askReminder()}
                  style={styles.reminderLine}
                />
              ) : line === 'set' ? (
                <Text style={[styles.detail, styles.reminderLine]}>
                  {`Reminder set for ${formatMowDay(win.opensAt)}`}
                </Text>
              ) : null}
            </>
          ) : win.kind === 'noWindow' ? (
            <Text style={styles.windowTitle}>{win.title}</Text>
          ) : (
            <>
              <Text style={[styles.windowTitle, styles.muted]}>Set your zone to see it</Text>
              <TextLink label="Choose zone" onPress={() => setZoneFromResult(true)} />
            </>
          )}
        </Card>
      ),
    );
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]} testID="first-run-result">
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={[styles.title, styles.resultTitle]} accessibilityRole="header">
            {header.title}
          </Text>
          {cards}
        </ScrollView>
        <View style={[styles.buttons, { paddingBottom: bottomPad }]}>
          {/* One filled button: Log your last mow when the goal is the mowing clock. */}
          <Button
            label="Log your last mow"
            variant={header.logFirst ? 'primary' : 'secondary'}
            fullWidth
            onPress={logLastMow}
          />
          <View style={styles.buttonGap} />
          <Button
            label="Go to Klippa"
            variant={header.logFirst ? 'secondary' : 'primary'}
            fullWidth
            onPress={goToKlippa}
          />
        </View>
      </View>
    );
  }

  if (step === null) return <View style={styles.screen} />;
  const copy = STEP_COPY[step];
  const showBack = zoneFromResult || index > 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]} testID={`first-run-${step}`}>
      <View style={styles.topBar}>
        {showBack ? (
          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            style={styles.topButton}
          >
            <BackChevron />
          </Pressable>
        ) : (
          <View style={styles.topButton} />
        )}
        <Pressable
          onPress={skip}
          accessibilityRole="button"
          accessibilityLabel="Skip"
          style={[styles.topButton, styles.skipButton]}
        >
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>
      <ProgressBar total={steps.length} filled={zoneFromResult ? steps.length : index + 1} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title} accessibilityRole="header">
          {copy.title}
        </Text>
        <Text style={styles.subtitle}>{copy.subtitle}</Text>

        {step === 'goal' ? (
          <Card style={styles.goalCard}>
            {GOALS.map((g, i) => (
              <Pressable
                key={g.value}
                onPress={() => pickGoal(g.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: goal === g.value }}
                accessibilityLabel={g.title}
                accessibilityHint={g.subtitle}
                style={({ pressed }) => [
                  styles.goalRow,
                  i > 0 && styles.goalDivided,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.goalText}>
                  <Text style={styles.goalTitle}>{g.title}</Text>
                  <Text style={styles.goalSubtitle}>{g.subtitle}</Text>
                </View>
                {goal === g.value ? <Check /> : null}
              </Pressable>
            ))}
          </Card>
        ) : null}

        {step === 'zone' ? (
          <>
            <View style={styles.chipGrid}>
              {USDA_ZONES.map((z) => (
                <Chip
                  key={z}
                  label={z}
                  selected={zone === z}
                  onPress={() => setZone(z)}
                  accessibilityLabel={`Zone ${z}`}
                />
              ))}
            </View>
            <TextLink label="Find your zone" onPress={openZoneFinder} style={styles.below} />
          </>
        ) : null}

        {step === 'grass' ? (
          <>
            <View style={styles.chipGrid}>
              {GRASS_TYPES.map((g) => (
                <Chip key={g} label={g} selected={grass === g} onPress={() => setGrass(g)} />
              ))}
            </View>
            <Text style={[styles.detail, styles.below]}>
              Not sure? Skip this. You can set it per zone on the Lawn tab.
            </Text>
          </>
        ) : null}

        {step === 'trace' ? (
          <Card style={styles.traceCard}>
            <LawnPlaceholder />
            <Text style={[styles.detail, styles.below]}>Your square footage shows on every mow.</Text>
            <Text style={styles.detail}>The outline stays on your phone.</Text>
          </Card>
        ) : null}
      </ScrollView>

      {step === 'goal' ? null : (
        <View style={[styles.buttons, { paddingBottom: bottomPad }]}>
          {step === 'zone' ? (
            <Button
              label="Continue"
              variant="primary"
              fullWidth
              disabled={zone === null || savingZone}
              onPress={() => void saveZone()}
            />
          ) : step === 'grass' ? (
            <Button
              label="Continue"
              variant="primary"
              fullWidth
              disabled={grass === null || savingGrass}
              onPress={() => void continueGrass()}
            />
          ) : (
            <Button
              label="Trace my lawn"
              variant="primary"
              fullWidth
              onPress={() => void openTrace()}
            />
          )}
        </View>
      )}
    </View>
  );
}

/** The Statistics progress gate's look: one segment per shown step, 6 tall, full width. */
function ProgressBar({ total, filled }: { total: number; filled: number }) {
  return (
    <View
      style={styles.progress}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${Math.min(filled, total)} of ${total}`}
      testID="first-run-progress"
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          testID={i < filled ? 'progress-filled' : 'progress-empty'}
          style={[styles.segment, { backgroundColor: i < filled ? colors.primary : colors.track }]}
        />
      ))}
    </View>
  );
}

function TextLink({
  label,
  onPress,
  style,
}: {
  label: string;
  onPress: () => void;
  style?: object;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.textLinkWrap, style, pressed && styles.pressed]}
    >
      <Text style={styles.textLink}>{label}</Text>
    </Pressable>
  );
}

function BackChevron() {
  return (
    <Svg width={22} height={22} viewBox="0 0 16 16" accessibilityElementsHidden>
      <Path
        d="M10 3L5 8l5 5"
        fill="none"
        stroke={colors.ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function Check() {
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" testID="goal-check" accessibilityElementsHidden>
      <Path
        d="M5 11.5l4 4 8-9"
        fill="none"
        stroke={colors.primary}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** The empty Lawn hero's dashed outline, 120 tall. */
function LawnPlaceholder() {
  return (
    <Svg
      width="100%"
      height={120}
      viewBox="0 0 320 140"
      testID="first-run-lawn-placeholder"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M70 30L230 16L250 100L130 126L60 96Z"
        fill="none"
        stroke={colors.placeholderStroke}
        strokeWidth={2}
        strokeDasharray="6 5"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  topButton: { minWidth: 44, minHeight: 44, justifyContent: 'center' },
  skipButton: { alignItems: 'flex-end' },
  skip: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.textSecondary },
  progress: {
    flexDirection: 'row',
    gap: 4,
    marginTop: spacing.lg,
    marginHorizontal: spacing.lg,
  },
  segment: { flex: 1, height: 6, borderRadius: 3 },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  title: {
    marginTop: spacing.xl,
    fontSize: typography.largeTitle,
    fontWeight: '700',
    color: colors.ink,
  },
  resultTitle: { marginBottom: spacing.sm },
  subtitle: {
    marginTop: spacing.sm,
    fontSize: typography.settingTitle,
    color: colors.textSecondary,
  },
  goalCard: { marginTop: spacing.xl, paddingVertical: 0 },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    minHeight: 64,
  },
  goalDivided: { borderTopWidth: 1, borderTopColor: colors.hairlineOnSurface },
  goalText: { flex: 1, paddingRight: spacing.md },
  goalTitle: { fontSize: typography.body, fontWeight: '600', color: colors.ink },
  goalSubtitle: { marginTop: 2, fontSize: typography.bodySmall, color: colors.textSecondary },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xl },
  below: { marginTop: spacing.lg },
  traceCard: { marginTop: spacing.xl, alignItems: 'stretch' },
  detail: { marginTop: spacing.sm, fontSize: typography.bodySmall, color: colors.textSecondary },
  buttons: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  buttonGap: { height: spacing.sm },
  resultCard: { marginTop: spacing.lg },
  totalRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: spacing.sm },
  total: { fontSize: typography.heroValue, fontWeight: '700', color: colors.ink },
  totalUnit: { fontSize: typography.settingTitle, color: colors.textSecondary },
  muted: { color: colors.textMuted },
  windowTitle: {
    marginTop: spacing.sm,
    fontSize: typography.statValue,
    fontWeight: '600',
    color: colors.ink,
  },
  reminderLine: { marginTop: spacing.md },
  textLinkWrap: { alignSelf: 'flex-start', marginTop: spacing.sm },
  textLink: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.primary },
  pressed: { opacity: 0.7 },
});
