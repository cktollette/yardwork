import { useMemo, useState } from 'react';
import { Image, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import Button from '../components/Button';
import Card from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import LargeHeader from '../components/LargeHeader';
import Pill from '../components/Pill';
import { useAsyncResource } from '../components/useAsyncResource';
import { useTabBarClearance } from '../navigation/tabBarMetrics';
import { colors, radii, spacing, typography } from '../theme';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import { buildLogCard, groupMowsByMonth } from './logFeed';
import { seasonOpener } from './seasonOpener';
import type { Mow, Zone } from './models';
import { isIdle } from './mowSegments';
import type { RootTabScreenProps } from './navigation';
import { useInProgressTimer } from './useInProgressTimer';

// The Log tab's root screen. Navigates to MowDetail, which pushes on the root
// stack (reachable via the composite navigation prop).
type Props = RootTabScreenProps<'Log'>;

const PHOTO_HEIGHT = 150;

/** One session in the feed. Everything it shows comes from buildLogCard. */
function FeedCard({
  mow,
  zones,
  seasonOpener,
  onPress,
}: {
  mow: Mow;
  zones: Zone[];
  seasonOpener: boolean;
  onPress: () => void;
}) {
  const card = buildLogCard(mow, zones, { seasonOpener });
  // A photo whose file will not load is treated as absent, never a blank block.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const photoUri = card.photoUri !== failedUri ? card.photoUri : null;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
      accessibilityRole="button"
      accessibilityLabel={card.accessibilityLabel}
      testID="log-card"
    >
      <Card style={styles.card}>
        <View style={styles.headingRow}>
          <Eyebrow>{card.heading}</Eyebrow>
          {card.jobLabel !== null && <Eyebrow testID="log-card-job">{card.jobLabel}</Eyebrow>}
        </View>
        <View style={styles.stats}>
          {card.stats.map((stat) => (
            <View key={stat.label}>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>
        {photoUri !== null && (
          <Image
            source={{ uri: photoUri }}
            style={styles.photo}
            accessibilityLabel="After photo"
            onError={() => setFailedUri(photoUri)}
            testID="log-card-photo"
          />
        )}
        {(card.pills.length > 0 || card.seasonPill !== null) && (
          <View style={styles.pills}>
            {card.seasonPill !== null && <Pill label={card.seasonPill} tone="positive" />}
            {card.pills.map((label) => (
              <Pill key={label} label={label} />
            ))}
          </View>
        )}
        {card.notes !== null && (
          <Text style={styles.notes} numberOfLines={1}>
            {card.notes}
          </Text>
        )}
      </Card>
    </Pressable>
  );
}

/** Cards sit 12 apart on the Log. */
function CardSeparator() {
  return <View style={styles.separator} />;
}

/**
 * The Log tab: every logged session as a feed, grouped by month, newest first.
 * Reads go through the repositories; grouping and card content are pure
 * (logFeed.ts). Reloads on focus so a just-saved or just-edited session shows.
 */
export default function MowListScreen({ navigation }: Props) {
  // The floating tab bar takes no layout space; the last row must clear it.
  const tabBarClearance = useTabBarClearance();
  const timer = useInProgressTimer();
  const { status, data, reload } = useAsyncResource(() =>
    Promise.all([mowRepository.listMows(), propertyRepository.getOrCreateDefault()]),
  );
  const mows = data?.[0] ?? null;
  const sections = useMemo(() => (mows ? groupMowsByMonth(mows) : []), [mows]);
  // The one session (at most) that opened this year's season.
  const openerId = useMemo(() => (mows ? seasonOpener(mows, Date.now())?.id : undefined), [mows]);

  // A rejected read surfaces the error state instead of hanging on blank.
  if (status === 'error') {
    return (
      <View style={styles.container}>
        <LargeHeader title="Log" />
        <ErrorState onRetry={reload} />
      </View>
    );
  }
  // Still loading the first read: the header on bare ground, not a flash of "empty".
  if (data === null) {
    return (
      <View style={styles.container}>
        <LargeHeader title="Log" />
      </View>
    );
  }
  const zones = data[1].zones;

  if (sections.length === 0) {
    const mowInProgress = timer.loaded && !isIdle(timer.state);
    return (
      <View style={styles.container}>
        <LargeHeader title="Log" />
        <View style={[styles.empty, { paddingBottom: tabBarClearance }]}>
          <Text style={styles.emptyTitle}>No mows yet</Text>
          <Text style={styles.emptyHint}>Start the timer to log your first mow.</Text>
          {/* While the first mow is running the banner carries Finish instead. */}
          {!mowInProgress && (
            <View style={styles.emptyAction}>
              <Button
                label="Start mow"
                variant="primary"
                fullWidth
                onPress={() => navigation.navigate('Mow')}
              />
            </View>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LargeHeader title="Log" />
      <SectionList
        style={styles.container}
        contentContainerStyle={[styles.listContent, { paddingBottom: tabBarClearance }]}
        sections={sections}
        keyExtractor={(mow) => mow.id}
        stickySectionHeadersEnabled={false}
        // Spacing is a separator and header padding, not `gap`: the list wraps
        // empty section footers and spacers in cells that would each take a gap.
        ItemSeparatorComponent={CardSeparator}
        renderSectionHeader={({ section }) => (
          <View style={styles.month} testID="log-month">
            <Eyebrow>{section.title}</Eyebrow>
            <Text style={styles.monthCount}>{section.countLabel}</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <FeedCard
            mow={item}
            zones={zones}
            seasonOpener={item.id === openerId}
            onPress={() => navigation.navigate('MowDetail', { mowId: item.id })}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
  },
  separator: { height: spacing.md },
  month: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  monthCount: {
    fontSize: typography.caption,
    color: colors.textSecondary,
  },
  card: { padding: spacing.lg, gap: spacing.md },
  pressed: { opacity: 0.7 },
  headingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: spacing.md,
  },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 28,
    rowGap: spacing.xs,
    // The heading and the numbers read as one block.
    marginTop: -spacing.xs,
  },
  statValue: {
    fontSize: typography.feedValue,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: typography.footnote,
    color: colors.textSecondary,
  },
  photo: {
    height: PHOTO_HEIGHT,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  notes: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  emptyTitle: {
    fontSize: typography.title,
    fontWeight: '600',
    color: colors.ink,
  },
  emptyHint: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyAction: { alignSelf: 'stretch', marginTop: spacing.md },
});
