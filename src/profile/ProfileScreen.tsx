import { useState } from 'react';
import * as Application from 'expo-application';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import appConfig from '../../app.json';
import Card from '../components/Card';
import ErrorState from '../components/ErrorState';
import StatRing from '../components/StatRing';
import { useAsyncResource } from '../components/useAsyncResource';
import { equipmentRepository } from '../equipment/asyncStorageRepositories';
import { coveredAreaSqFt, totalAreaSqFt } from '../lawn/zones';
import { isLeafCleanup } from '../mow/job';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import type { RootTabScreenProps } from '../mow/navigation';
import { deriveStats } from '../stats/deriveStats';
import { useTabBarClearance } from '../navigation/tabBarMetrics';
import { colors, radii, spacing, typography } from '../theme';
import { FEEDBACK_EMAIL, buildFeedbackMailto } from './feedback';
import LocationSheet from './LocationSheet';
import PencilIcon from './PencilIcon';
import { resolveCountryName } from './location';
import { formatProfileLocationLine, profileDisplayName } from './profileHeader';
import {
  garageSubtitle,
  mowsSubtitle,
  myLawnSubtitle,
  statisticsSubtitle,
} from './sections';

type Props = RootTabScreenProps<'Profile'>;

/** A Strava-style tappable section row with a live subtitle. */
function SectionRow({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
      <Text style={styles.chevron}>{'>'}</Text>
    </Pressable>
  );
}

/**
 * Opens the user's mail app on a prefilled feedback email. Nothing is sent by the
 * app itself. If no app handles mailto: at all, say so and show the address
 * (failures are never silent).
 */
async function sendFeedback(): Promise<void> {
  const url = buildFeedbackMailto({
    // What the installed binary reports; app.json is the fallback (it can run
    // ahead of the binary only in development).
    appVersion: Application.nativeApplicationVersion ?? appConfig.expo.version,
    buildNumber: Application.nativeBuildVersion,
    osName: Platform.OS === 'ios' ? 'iOS' : 'Android',
    osVersion: String(Platform.Version),
  });
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Could not open your mail app', `Email us at ${FEEDBACK_EMAIL} and tell us what to fix.`);
  }
}

/** The feedback row in its own card, so it does not read as a fifth navigation section. */
function FeedbackCard() {
  return (
    <Card>
      <SectionRow title="Send feedback" subtitle="Email the Klippa team" onPress={sendFeedback} />
    </Card>
  );
}

export default function ProfileScreen({ navigation }: Props) {
  // The floating tab bar takes no layout space; the last row must clear it.
  const tabBarClearance = useTabBarClearance();
  const [sheetOpen, setSheetOpen] = useState(false);

  // Refreshes on focus (and via reload() after a location save).
  const { status, data, reload } = useAsyncResource(() =>
    Promise.all([
      propertyRepository.getOrCreateDefault(),
      mowRepository.listMows(),
      equipmentRepository.list(),
    ]).then(([prop, loadedMows, equipment]) => ({
      property: prop,
      mows: loadedMows,
      equipmentCount: equipment.length,
    })),
  );

  // A rejected read surfaces the error state instead of hanging on blank.
  // Feedback stays reachable here: a failed load is when it is most needed.
  if (status === 'error') {
    return (
      <View style={styles.container}>
        <ErrorState onRetry={reload} />
        <View style={styles.errorFooter}>
          <FeedbackCard />
        </View>
      </View>
    );
  }
  // First read in flight: render nothing rather than flash the fallback state.
  if (data === null) return <View style={styles.container} />;
  const { property, mows, equipmentCount } = data;

  const displayName = profileDisplayName(property);
  const locationLine = formatProfileLocationLine({
    city: property.locationCity,
    region: property.locationRegion,
    countryName: resolveCountryName(property.locationCountry),
    zone: property.hardinessZone,
    grassTypes: property.zones.map((z) => z.grassType),
  });

  const totalArea = totalAreaSqFt(property.zones);
  const areaSqFt = totalArea > 0 ? totalArea : null;
  const stats = deriveStats(
    mows.map((m) => ({ ...m, coveredAreaSqFt: coveredAreaSqFt(m.zoneIds, property.zones) })),
    { areaSqFt, now: Date.now() },
  );
  // Newest-first. "Last mow" means a mow: a leaf cleanup is skipped.
  const lastMowStartedAt = mows.find((m) => !isLeafCleanup(m))?.startedAt ?? null;
  const lastLeafStartedAt = mows.find((m) => isLeafCleanup(m))?.startedAt ?? null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: tabBarClearance }]}
    >
      {/* Header: name + tappable location/identity line. */}
      <View style={styles.header}>
        <Text style={styles.name}>{displayName}</Text>
        <Pressable
          onPress={() => setSheetOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Edit location"
          style={({ pressed }) => pressed && styles.pressed}
        >
          {locationLine ? (
            // The line wraps (no numberOfLines cap); a muted pencil icon trails it
            // inside the same tap target. (The ASCII rule governs text strings, not
            // vector icons.)
            <View style={styles.locationRow}>
              <Text style={styles.location}>{locationLine}</Text>
              <PencilIcon />
            </View>
          ) : (
            // No fields yet: a discoverable placeholder row in the same slot.
            <Text style={styles.locationEmpty}>Add location</Text>
          )}
        </Pressable>
      </View>

      {/* Stats block — reuses deriveStats; distance is gated on activity data. */}
      <Card>
        <Text style={styles.cardLabel}>Stats</Text>
        <View style={styles.rings}>
          <StatRing value={stats.lifetimeMows} label="mows" />
          <StatRing value={stats.lifetimeHours.toFixed(1)} label="hours" />
          <StatRing value={stats.currentStreakWeeks} label="streak" />
          {stats.lifetimeDistanceMi !== null ? (
            <StatRing value={stats.lifetimeDistanceMi.toFixed(1)} label="miles" />
          ) : null}
        </View>
        {stats.lifetimeDistanceMi === null && (
          <Text style={styles.hint}>
            Mow with your phone or watch on you to track distance.
          </Text>
        )}
        {/* Mow Trend Chart slot (future) — intentionally left empty this branch. */}
      </Card>

      {/* Sections list. */}
      <Card>
        <SectionRow
          title="Statistics"
          subtitle={statisticsSubtitle(stats)}
          onPress={() => navigation.navigate('Statistics')}
        />
        <SectionRow
          title="Mows"
          subtitle={mowsSubtitle(lastMowStartedAt, Date.now(), lastLeafStartedAt)}
          onPress={() => navigation.navigate('Log')}
        />
        <SectionRow
          title="My Lawn"
          subtitle={myLawnSubtitle(property.zones.length, totalArea)}
          onPress={() => navigation.navigate('Lawn')}
        />
        <SectionRow
          title="Garage"
          subtitle={garageSubtitle(equipmentCount)}
          onPress={() => navigation.navigate('Garage')}
        />
      </Card>

      <FeedbackCard />

      {sheetOpen && (
        <LocationSheet
          property={property}
          onClose={() => setSheetOpen(false)}
          onSaved={reload}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  errorFooter: { padding: spacing.lg },
  header: { gap: spacing.xs },
  name: { fontSize: typography.titleLarge, fontWeight: '700', color: colors.ink },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  location: { flex: 1, fontSize: typography.body, color: colors.textSecondary },
  locationEmpty: { fontSize: typography.body, color: colors.primary },
  cardLabel: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  rings: { flexDirection: 'row', justifyContent: 'space-around' },
  hint: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  pressed: { opacity: 0.7 },
  rowText: { gap: spacing.xs },
  rowTitle: { fontSize: typography.body, fontWeight: '600', color: colors.ink },
  rowSubtitle: { fontSize: typography.bodySmall, color: colors.textSecondary },
  chevron: { fontSize: typography.heading, color: colors.textMuted },
});
