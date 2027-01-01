import { useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import Chip from '../components/Chip';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import SegmentedControl from '../components/SegmentedControl';
import { useAsyncResource } from '../components/useAsyncResource';
import LawnArt from '../lawn/LawnArt';
import { hasDrawableZone } from '../lawn/lawnArtGeometry';
import { propertyRepository } from '../mow/asyncStorageRepositories';
import type { RootStackScreenProps } from '../mow/navigation';
import { colors, radii, spacing, typography } from '../theme';
import {
  defaultPlan,
  headingName,
  PATTERN_HEADINGS,
  PATTERN_KINDS,
  suggestHeading,
  type MowPattern,
  type PatternHeading,
} from './pattern';
import { readPatternPlan, writePatternPlan } from './planStore';

type Props = RootStackScreenProps<'PatternPlanner'>;

const SCREEN_PADDING = spacing.lg;
const MAX_PREVIEW = 360;

export const WHY_LINE =
  "Switching direction each mow keeps the grass standing straight and the wheels out of last week's tracks.";

/**
 * The Pattern planner (pattern-planner.md section 4): pick a kind and a direction, see it on
 * your own lawn, and save it as the plan for the next mow. The preview changes live; nothing
 * is saved until `Use for my next mow`.
 */
export default function PatternPlannerScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const { status, data, reload } = useAsyncResource(() =>
    Promise.all([propertyRepository.getOrCreateDefault(), readPatternPlan()]).then(
      ([property, plan]) => ({ property, plan }),
    ),
  );
  // The user's edits; until the first one the saved plan (or the default) shows.
  const [draft, setDraft] = useState<MowPattern | null>(null);
  const [saving, setSaving] = useState(false);
  // Two taps in one frame both see `saving` false; the ref stops the second save.
  const savingRef = useRef(false);

  if (status === 'error') return <ErrorState onRetry={reload} />;
  if (data === null) return <View style={styles.container} />;

  const { property } = data;
  // No mow carries a pattern until the hookup (spec section 10, PR 2): no history yet.
  const lastHeading: PatternHeading | null = null;

  if (!hasDrawableZone(property.zones)) {
    return (
      <View style={[styles.container, styles.emptyScreen]}>
        <Text style={styles.emptyText}>Draw your lawn to plan a pattern.</Text>
        <Button
          label="Draw your lawn"
          variant="primary"
          onPress={() =>
            navigation.navigate('LawnDraw', { propertyId: property.id, mode: 'create' })
          }
        />
      </View>
    );
  }

  const plan = draft ?? data.plan ?? defaultPlan(lastHeading);
  const suggested = suggestHeading(lastHeading, plan.kind);
  const preview = Math.min(width - 2 * SCREEN_PADDING - 2 * CARD_PADDING, MAX_PREVIEW);

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await writePatternPlan(plan);
      navigation.goBack();
    } catch (e) {
      if (__DEV__) console.warn(`[pattern] could not save the plan: ${String(e)}`);
      savingRef.current = false;
      setSaving(false);
      Alert.alert('Could not save your pattern', 'Please try again.');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card>
        <View style={[styles.preview, { height: preview }]} testID="pattern-preview">
          <LawnArt
            zones={property.zones}
            height={preview}
            pattern={plan}
            accessibilityLabel="Lawn drawing"
          />
          <CompassTag />
        </View>
      </Card>

      <View style={styles.kinds}>
        <SegmentedControl
          options={PATTERN_KINDS}
          value={plan.kind}
          onChange={(kind) => kind && setDraft({ ...plan, kind })}
          accessibilityLabel="Pattern"
        />
      </View>

      <View style={styles.direction}>
        <Eyebrow>DIRECTION</Eyebrow>
        <View style={styles.chips}>
          {PATTERN_HEADINGS.map((heading) => {
            const name = headingName(heading);
            const isSuggested = heading === suggested;
            return (
              <View key={heading} style={styles.chipColumn}>
                <Chip
                  label={name}
                  selected={plan.heading === heading}
                  onPress={() => setDraft({ ...plan, heading })}
                  accessibilityLabel={isSuggested ? `${name}, suggested` : name}
                  style={styles.chip}
                />
                {isSuggested && (
                  // The chip already says `suggested` to VoiceOver.
                  <Text
                    style={styles.suggested}
                    testID="pattern-suggested"
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                  >
                    Suggested
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      </View>

      <Text style={styles.why}>{WHY_LINE}</Text>

      <View style={styles.save}>
        <Button
          label="Use for my next mow"
          variant="primary"
          fullWidth
          disabled={saving}
          onPress={save}
        />
      </View>
    </ScrollView>
  );
}

/** `N` with a small up arrow: north is up on the art, not the street view people picture. */
function CompassTag() {
  return (
    <View
      style={styles.compass}
      pointerEvents="none"
      accessible
      accessibilityLabel="North is up"
      testID="pattern-compass"
    >
      <Svg width={8} height={10} viewBox="0 0 8 10" accessibilityElementsHidden>
        <Path
          d="M4 9V1M1 4l3-3 3 3"
          fill="none"
          stroke={colors.ink}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <Text style={styles.compassText} allowFontScaling={false}>
        N
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: SCREEN_PADDING },
  emptyScreen: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SCREEN_PADDING,
    gap: spacing.lg,
  },
  emptyText: { fontSize: typography.body, color: colors.ink, textAlign: 'center' },
  // A `background` panel under the art, so the white compass tag has ground to sit on.
  preview: {
    borderRadius: 8,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  compass: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  compassText: { fontSize: typography.compassTag, fontWeight: '600', color: colors.ink },
  kinds: { marginTop: spacing.lg },
  direction: { marginTop: spacing.lg },
  chips: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  chipColumn: { flex: 1, alignItems: 'center' },
  chip: { alignSelf: 'stretch', alignItems: 'center' },
  suggested: {
    marginTop: spacing.xs,
    fontSize: typography.patternSuggested,
    fontWeight: '500',
    color: colors.primary,
  },
  why: {
    marginTop: spacing.md,
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
  },
  save: { marginTop: spacing.xl },
});
