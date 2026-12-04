import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Chevron from '../components/Chevron';
import ChipRow from '../components/ChipRow';
import { propertyRepository } from '../mow/asyncStorageRepositories';
import type { Property } from '../mow/models';
import { colors, radii, spacing, typography } from '../theme';
import CountryPicker from './CountryPicker';
import SearchablePicker, { type PickerOption } from './SearchablePicker';
import {
  LOCATION_FIELD_MAX,
  US_STATES,
  USDA_ZONES,
  normalizeLocationPatch,
  resolveCountryName,
  resolveStateName,
} from './location';

/** State picker options: "TX - Texas" shown, "TX" stored; name is searchable too. */
const STATE_OPTIONS: readonly PickerOption[] = US_STATES.map((s) => ({
  code: s.code,
  label: `${s.code} - ${s.name}`,
  keywords: s.name,
}));

/**
 * The single sheet for the Property's disclosed location. Field order is
 * Country -> State/Region -> City. Country defaults to US on a fresh property.
 * Under US the region is a bundled state picker (stores the code, never free
 * text); any other country makes it free-text "Region". Changing the country
 * clears the region (both directions); the city is preserved. Save normalizes and
 * writes through the property repo's write-queue (D-052).
 *
 * Drawn as the redesign's Sheet: `surface`, top radius 24, a `track` grabber,
 * padding 24, over `scrim`. Fields are filled `background` wells, not outlines.
 */
export const LOCATION_SHEET_SUB = 'Shown on your profile. Never tracked.';

/** Sheet geometry from the redesign spec (Shared components, Sheet). */
const SHEET_RADIUS = 24;
const SHEET_PADDING = 24;

export default function LocationSheet({
  property,
  onClose,
  onSaved,
}: {
  property: Property;
  onClose: () => void;
  onSaved: () => void;
}) {
  const hasAnyLocation = !!(
    property.locationCity ||
    property.locationRegion ||
    property.locationCountry ||
    property.hardinessZone
  );
  const [city, setCity] = useState(property.locationCity ?? '');
  const [region, setRegion] = useState<string | undefined>(property.locationRegion);
  // Fresh property (no fields yet) defaults to US.
  const [country, setCountry] = useState<string | undefined>(
    property.locationCountry ?? (hasAnyLocation ? undefined : 'US'),
  );
  const [zone, setZone] = useState<string | undefined>(property.hardinessZone);
  const [pickingCountry, setPickingCountry] = useState(false);
  const [pickingState, setPickingState] = useState(false);
  const [saving, setSaving] = useState(false);
  const insets = useSafeAreaInsets();

  const isUS = country === 'US';

  // Any country change clears the region (US<->other), but keeps the city.
  const changeCountry = (next: string | undefined) => {
    setCountry(next);
    setRegion(undefined);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await propertyRepository.updateLocation(
        property.id,
        normalizeLocationPatch({
          locationCity: city,
          locationRegion: region,
          locationCountry: country,
          hardinessZone: zone,
        }),
      );
      onSaved();
      onClose();
    } catch {
      // Convention: reads get a screen-level error state; MUTATIONS get an
      // Alert. Surface the failure and keep the sheet open so the user can
      // retry — never swallow it silently (this used to fail invisibly).
      setSaving(false);
      Alert.alert("Couldn't save location", 'Please try again.');
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: SHEET_PADDING + insets.bottom },
          ]}
          keyboardShouldPersistTaps="handled"
          // Keeps City above the keyboard: the sheet sits at the bottom edge.
          automaticallyAdjustKeyboardInsets
          accessibilityViewIsModal
        >
          <View style={styles.grabber} testID="sheet-grabber" />
          <View style={styles.heading}>
            <Text style={styles.title} accessibilityRole="header">
              Location
            </Text>
            <Text style={styles.sub}>{LOCATION_SHEET_SUB}</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Country</Text>
            <View style={styles.inlineRow}>
              <Pressable
                onPress={() => setPickingCountry(true)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Select country"
                style={({ pressed }) => [styles.input, styles.picker, pressed && styles.pressed]}
              >
                <Text
                  style={[styles.inputValue, !country && styles.inputPlaceholder]}
                  numberOfLines={1}
                >
                  {resolveCountryName(country) ?? 'Select country'}
                </Text>
                <Chevron color={colors.textMuted} />
              </Pressable>
              {country && (
                <Pressable
                  onPress={() => changeCountry(undefined)}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel="Clear country"
                  hitSlop={8}
                >
                  <Text style={styles.clear}>Clear</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{isUS ? 'State' : 'Region'}</Text>
            {isUS ? (
              <View style={styles.inlineRow}>
                <Pressable
                  onPress={() => setPickingState(true)}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel="Select state"
                  style={({ pressed }) => [styles.input, styles.picker, pressed && styles.pressed]}
                >
                  <Text
                    style={[styles.inputValue, !region && styles.inputPlaceholder]}
                    numberOfLines={1}
                  >
                    {region ? `${region} - ${resolveStateName(region)}` : 'Select state'}
                  </Text>
                  <Chevron color={colors.textMuted} />
                </Pressable>
                {region && (
                  <Pressable
                    onPress={() => setRegion(undefined)}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="Clear state"
                    hitSlop={8}
                  >
                    <Text style={styles.clear}>Clear</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <TextInput
                style={[styles.input, styles.inputValue]}
                value={region ?? ''}
                onChangeText={setRegion}
                maxLength={LOCATION_FIELD_MAX}
                placeholder="Region"
                placeholderTextColor={colors.textMuted}
                editable={!saving}
                accessibilityLabel="Region"
              />
            )}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>City</Text>
            <TextInput
              style={[styles.input, styles.inputValue]}
              value={city}
              onChangeText={setCity}
              maxLength={LOCATION_FIELD_MAX}
              placeholder="City"
              placeholderTextColor={colors.textMuted}
              editable={!saving}
              accessibilityLabel="City"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>USDA hardiness zone</Text>
            {/* One line that scrolls sideways and bleeds to the sheet's edges. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.zoneScroll}
              contentContainerStyle={styles.zoneScrollContent}
              keyboardShouldPersistTaps="handled"
              testID="zone-scroll"
            >
              <ChipRow
                options={USDA_ZONES}
                selected={zone}
                onChange={setZone}
                clearable
                wrap={false}
                disabled={saving}
                accessibilityLabel={(z) => `Zone ${z}`}
              />
            </ScrollView>
          </View>

          <View style={styles.actions}>
            <Button
              label={saving ? 'Saving...' : 'Save'}
              variant="primary"
              fullWidth
              onPress={save}
              disabled={saving}
            />
            <Button label="Cancel" variant="text" fullWidth onPress={onClose} disabled={saving} />
          </View>
        </ScrollView>
      </View>

      {pickingCountry && (
        <CountryPicker
          selectedCode={country}
          onSelect={(code) => {
            changeCountry(code);
            setPickingCountry(false);
          }}
          onClose={() => setPickingCountry(false)}
        />
      )}
      {pickingState && (
        <SearchablePicker
          options={STATE_OPTIONS}
          selectedCode={region}
          onSelect={(code) => {
            setRegion(code);
            setPickingState(false);
          }}
          onClose={() => setPickingState(false)}
          searchLabel="Search states"
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' },
  sheet: {
    // Never taller than the screen: a short phone scrolls the sheet instead.
    flexGrow: 0,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
  },
  content: {
    paddingHorizontal: SHEET_PADDING,
    paddingTop: spacing.md,
    gap: spacing.lg,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.track,
  },
  heading: { gap: spacing.xs },
  title: { fontSize: typography.sheetTitle, fontWeight: '700', color: colors.ink },
  sub: { fontSize: typography.bodySmall, color: colors.textSecondary },
  field: { gap: spacing.sm },
  label: { fontSize: typography.bodySmall, color: colors.textSecondary },
  input: {
    minHeight: 48,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
  },
  picker: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  inputValue: { flexShrink: 1, fontSize: typography.body, color: colors.ink },
  inputPlaceholder: { color: colors.textMuted },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  clear: { fontSize: typography.bodySmall, color: colors.primary, fontWeight: '600' },
  zoneScroll: { marginHorizontal: -SHEET_PADDING, flexGrow: 0 },
  zoneScrollContent: { paddingHorizontal: SHEET_PADDING },
  actions: { gap: spacing.xs, marginTop: spacing.sm },
  pressed: { opacity: 0.7 },
});
