import { useEffect, useRef, useState } from 'react';
import * as Application from 'expo-application';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import appConfig from '../../app.json';
import { applyConsent, readConsent, writeConsent } from '../analytics';
import Card, { CARD_PADDING } from '../components/Card';
import ErrorState from '../components/ErrorState';
import ListRow from '../components/ListRow';
import StatRow, { type StatCell } from '../components/StatRow';
import { useAsyncResource } from '../components/useAsyncResource';
import { equipmentRepository } from '../equipment/asyncStorageRepositories';
import LawnAvatar from '../lawn/LawnAvatar';
import { coveredAreaSqFt, totalAreaSqFt } from '../lawn/zones';
import { isLeafCleanup, isMowJob } from '../mow/job';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import type { RootTabScreenProps } from '../mow/navigation';
import { deriveStats } from '../stats/deriveStats';
import { useTabBarClearance } from '../navigation/tabBarMetrics';
import { colors, spacing, typography } from '../theme';
import { reminderService, syncReminder } from '../reminder';
import { FEEDBACK_EMAIL, buildFeedbackMailto } from './feedback';
import LocationSheet from './LocationSheet';
import { resolveCountryName } from './location';
import { formatProfileLocationLine, profileDisplayName } from './profileHeader';
import {
  garageSubtitle,
  mowsSubtitle,
  myLawnSubtitle,
  statisticsSubtitle,
} from './sections';

type Props = RootTabScreenProps<'Profile'>;

const AVATAR_SIZE = 64;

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

/** The public summary of what the app collects (site/trust.html). */
export const TRUST_URL = 'https://getklippa.com/trust.html';

/** The privacy policy itself (Apple 5.1.1(i): easy to reach in the app). */
export const PRIVACY_URL = 'https://getklippa.com/privacy.html';
/** The weather sources' own sites, for their credit line (Open-Meteo is CC BY 4.0). */
export const OPEN_METEO_URL = 'https://open-meteo.com/';
export const OPENWEATHER_URL = 'https://openweathermap.org/';

/** Opens a page in the browser; a failure says where to find it. */
async function openPage(url: string, fallback: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Could not open the page', fallback);
  }
}

const openTrust = () =>
  openPage(TRUST_URL, 'Visit getklippa.com/trust.html to see what we collect.');
const openPrivacy = () =>
  openPage(PRIVACY_URL, 'Visit getklippa.com/privacy.html to read the privacy policy.');

/**
 * Feedback and the usage data switch (D-107) in one card, so neither reads as
 * a fifth navigation section. Only the switch toggles; the row is not a button.
 * The setting is saved first: a failed save flips the switch back and says so.
 */
function SettingsCard() {
  // null until the saved value is read; an unreadable value reads as off.
  const [sharing, setSharing] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void readConsent().then((on) => {
      if (live) setSharing(on);
    });
    return () => {
      live = false;
    };
  }, []);
  // The last value on disk, so a failed save after quick taps flips back to it.
  const saved = useRef<boolean | null>(null);
  useEffect(() => {
    if (saved.current === null && sharing !== null) saved.current = sharing;
  }, [sharing]);
  const toggle = async (next: boolean) => {
    setSharing(next);
    try {
      await writeConsent(next);
    } catch {
      setSharing(saved.current);
      Alert.alert('Could not save setting', 'Please try again.');
      return;
    }
    saved.current = next;
    await applyConsent(next);
  };
  return (
    <View style={styles.settings}>
      <Card style={styles.listCard}>
        <ListRow title="Send feedback" subtitle="Email the Klippa team" onPress={sendFeedback} />
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>Share anonymous usage data</Text>
            <Text style={styles.settingSubtitle}>Usage events and crash reports. Never sold.</Text>
          </View>
          <Switch
            value={sharing ?? false}
            disabled={sharing === null}
            onValueChange={(next) => void toggle(next)}
            accessibilityLabel="Share anonymous usage data"
            trackColor={{ true: colors.primary }}
          />
        </View>
      </Card>
      <View style={styles.links}>
        <Pressable
          onPress={openTrust}
          accessibilityRole="link"
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.collectLinkText}>What we collect</Text>
        </Pressable>
        <Pressable
          onPress={openPrivacy}
          accessibilityRole="link"
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.collectLinkText}>Privacy policy</Text>
        </Pressable>
      </View>
      {/* Apple asks apps that read HealthKit to say so in the app itself (2.5.1). */}
      <Text style={styles.credit}>
        Steps, distance, and calories on a mow come from Apple Health, with your permission. Klippa
        never writes to it.
      </Text>
      {/* Credit for the weather behind grass growth (Open-Meteo, CC BY 4.0)
          and each mow's temperature (OpenWeather). */}
      <View style={styles.creditRow} testID="weather-credit">
        <Text style={styles.credit}>Weather data by</Text>
        <Pressable
          onPress={() => void openPage(OPEN_METEO_URL, 'Visit open-meteo.com.')}
          accessibilityRole="link"
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={[styles.credit, styles.creditLink]}>Open-Meteo.com</Text>
        </Pressable>
        <Text style={styles.credit}>(CC BY 4.0) and</Text>
        <Pressable
          onPress={() => void openPage(OPENWEATHER_URL, 'Visit openweathermap.org.')}
          accessibilityRole="link"
          hitSlop={8}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={[styles.credit, styles.creditLink]}>OpenWeather</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** A zone change reschedules the pre-emergent reminder (never prompts). */
async function resyncReminder(): Promise<void> {
  try {
    const [prop, mows] = await Promise.all([
      propertyRepository.getOrCreateDefault(),
      mowRepository.listMows(),
    ]);
    await syncReminder(reminderService, prop.hardinessZone, mows, Date.now());
  } catch (e) {
    if (__DEV__) console.warn(`[reminder] resync after the zone save failed: ${String(e)}`);
  }
}

export default function ProfileScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  // The floating tab bar takes no layout space; the last row must clear it.
  const tabBarClearance = useTabBarClearance();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Home's pre-emergent reminder row lands here to set or change the zone.
  const openLocation = route.params?.openLocation === true;
  useEffect(() => {
    if (!openLocation) return;
    setSheetOpen(true);
    navigation.setParams({ openLocation: undefined });
  }, [openLocation, navigation]);
  // The tab has no title bar: the content starts under the status bar.
  const topPadding = insets.top + spacing.xl;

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
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <ErrorState onRetry={reload} />
        <View style={[styles.errorFooter, { paddingBottom: tabBarClearance }]}>
          <SettingsCard />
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
  // Newest-first. "Last mow" means a mow: other jobs are skipped.
  const lastMowStartedAt = mows.find((m) => isMowJob(m))?.startedAt ?? null;
  const lastLeafStartedAt = mows.find((m) => isLeafCleanup(m))?.startedAt ?? null;

  // Miles need captured activity. Without any, the cell is left out and the
  // hint under the row says how to get it (a gate, never a null).
  const cells: StatCell[] = [
    { value: stats.lifetimeMows, label: stats.lifetimeMows === 1 ? 'mow' : 'mows' },
    { value: stats.lifetimeHours.toFixed(1), label: 'hours' },
    { value: stats.currentStreakWeeks, label: 'wk streak' },
  ];
  if (stats.lifetimeDistanceMi !== null) {
    cells.push({ value: stats.lifetimeDistanceMi.toFixed(1), label: 'miles' });
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPadding, paddingBottom: tabBarClearance },
      ]}
    >
      <View style={styles.identity}>
        <LawnAvatar zones={property.zones} size={AVATAR_SIZE} />
        <View style={styles.identityText}>
          <Text style={styles.name} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {displayName}
          </Text>
          {/* The whole line is the tap target; the trailing word names the action. */}
          <Pressable
            onPress={() => setSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Edit location"
            accessibilityHint={locationLine || undefined}
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}
          >
            {locationLine ? (
              <Text style={styles.location}>
                {locationLine}
                <Text style={styles.locationEdit}>{'  Edit'}</Text>
              </Text>
            ) : (
              // No fields yet: a discoverable link in the same slot.
              <Text style={styles.locationEdit}>Add location</Text>
            )}
          </Pressable>
        </View>
      </View>

      <View>
        <View style={styles.statBand}>
          <StatRow cells={cells} on="ground" />
        </View>
        {stats.lifetimeDistanceMi === null && (
          <Text style={styles.hint}>Mow with your phone or watch on you to track distance.</Text>
        )}
      </View>

      <Card style={styles.listCard}>
        <ListRow
          title="Statistics"
          subtitle={statisticsSubtitle(stats)}
          onPress={() => navigation.navigate('Statistics')}
        />
        <ListRow
          divided
          title="Mows"
          subtitle={mowsSubtitle(lastMowStartedAt, Date.now(), lastLeafStartedAt)}
          onPress={() => navigation.navigate('Log')}
        />
        <ListRow
          divided
          title="My Lawn"
          subtitle={myLawnSubtitle(property.zones.length, totalArea)}
          onPress={() => navigation.navigate('Lawn')}
        />
        <ListRow
          divided
          title="Garage"
          subtitle={garageSubtitle(equipmentCount)}
          onPress={() => navigation.navigate('Garage')}
        />
      </Card>

      <SettingsCard />

      {sheetOpen && (
        <LocationSheet
          property={property}
          onClose={() => setSheetOpen(false)}
          onSaved={() => {
            reload();
            void resyncReminder();
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, gap: spacing.xl },
  errorFooter: { paddingHorizontal: spacing.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  identityText: { flex: 1, gap: 2 },
  name: { fontSize: typography.profileName, fontWeight: '700', color: colors.ink },
  location: { fontSize: typography.bodySmall, lineHeight: 20, color: colors.textSecondary },
  locationEdit: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.primary },
  statBand: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.hairlineOnGround,
    paddingVertical: spacing.md,
  },
  hint: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  // Rows bring their own vertical padding; the card keeps the side padding.
  listCard: { paddingVertical: spacing.xs, paddingHorizontal: CARD_PADDING },
  pressed: { opacity: 0.7 },
  // The trust link sits 8 under the settings card, on the ground.
  settings: { gap: spacing.sm },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },
  settingText: { flex: 1, gap: 2 },
  settingTitle: { fontSize: typography.settingTitle, color: colors.ink },
  settingSubtitle: { fontSize: typography.caption, color: colors.textSecondary },
  links: { flexDirection: 'row', gap: spacing.lg },
  creditRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4 },
  credit: { fontSize: typography.caption, lineHeight: 18, color: colors.textSecondary },
  creditLink: { color: colors.primary },
  collectLinkText: { fontSize: typography.caption, fontWeight: '600', color: colors.primary },
});
