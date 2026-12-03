import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Button from '../components/Button';
import type { EquipmentType } from '../equipment/models';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import { formatDuration, formatMowDate } from './format';
import HocField from './HocField';
import { mostRecentHoc } from './hoc';
import BagsField from './BagsField';
import { mostRecentBags } from './bags';
import ToolTypePicker from './ToolTypePicker';
import { mostRecentToolTypes, normalizeToolTypes } from './tools';
import PhotoSlots, { type PhotoSlot } from './PhotoSlots';
import ZonePicker, { type PickerZone } from './ZonePicker';
import { needsShortMowConfirmation, shortMowConfirmationTitle } from './mowValidation';
import { captureWeatherForMow } from '../weather/captureWeatherForMow';
import { captureActivityForMow } from '../activity/captureActivityForMow';
import type { RootStackScreenProps } from './navigation';
import {
  dismissThirdMowPrompt,
  hasLawn,
  isThirdMowPromptDismissed,
  shouldPromptAfterMow,
} from '../lawn/prompts';
import { colors, radii, spacing, typography } from '../theme';

type Props = RootStackScreenProps<'SaveMow'>;

/**
 * Shown when the timer stops. Date and duration are pre-filled and read-only;
 * the only input is an optional note. Save persists via the repository (auto-
 * creating the default Property) and lands on the list; Discard drops the mow.
 */
export default function SaveMowScreen({ navigation, route }: Props) {
  const { draft } = route.params;
  const [notes, setNotes] = useState('');
  const [hocInches, setHocInches] = useState<number | undefined>(undefined);
  // Clippings bags starts UNSET and never auto-fills (bags are the exception per
  // mow, not the norm). `bagsSeed` holds the last-entered count so the "Add bags"
  // affordance can seed-on-tap; the field itself stays undefined until tapped.
  const [clippingBags, setClippingBags] = useState<number | undefined>(undefined);
  const [bagsSeed, setBagsSeed] = useState<number | undefined>(undefined);
  const [toolTypes, setToolTypes] = useState<EquipmentType[]>([]);
  const [beforePhotoUri, setBeforePhotoUri] = useState<string | undefined>(undefined);
  const [afterPhotoUri, setAfterPhotoUri] = useState<string | undefined>(undefined);
  // Lawn zones + the coverage selection (all selected by default = whole lawn).
  const [zones, setZones] = useState<PickerZone[]>([]);
  const [selectedZoneIds, setSelectedZoneIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const setPhoto = useCallback((slot: PhotoSlot, uri: string | undefined) => {
    if (slot === 'before') setBeforePhotoUri(uri);
    else setAfterPhotoUri(uri);
  }, []);

  const toggleZone = useCallback((zoneId: string) => {
    setSelectedZoneIds((prev) =>
      prev.includes(zoneId) ? prev.filter((z) => z !== zoneId) : [...prev, zoneId],
    );
  }, []);

  // Default HOC and job types from the most recent mow (progressive disclosure);
  // stash the most recent bag count as the seed-on-tap value only (no pre-fill).
  useEffect(() => {
    let active = true;
    Promise.all([mowRepository.listMows(), propertyRepository.getOrCreateDefault()]).then(
      ([mows, property]) => {
        if (!active) return;
        setHocInches(mostRecentHoc(mows));
        setBagsSeed(mostRecentBags(mows));
        setToolTypes(mostRecentToolTypes(mows) ?? []);
        // Every zone selected by default = whole lawn (collapses to absent on save).
        setZones(property.zones);
        setSelectedZoneIds(property.zones.map((z) => z.id));
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const toggleTool = useCallback((type: EquipmentType) => {
    setToolTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }, []);

  const performSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      // Every mow needs a Property (D-005); create the default on first save.
      const property = await propertyRepository.getOrCreateDefault();
      const trimmed = notes.trim();
      const normalizedTools = normalizeToolTypes(toolTypes);
      // "All zones selected" collapses to absent (whole lawn) — never a
      // full-membership array (that would be snapshotting; see models.ts). A
      // strict subset is stored explicitly.
      const isAllZones = selectedZoneIds.length === zones.length;
      const zoneIds = isAllZones ? undefined : selectedZoneIds;
      const saved = await mowRepository.saveMow({
        propertyId: property.id,
        startedAt: draft.startedAt,
        endedAt: draft.endedAt,
        durationSeconds: draft.durationSeconds,
        ...(trimmed ? { notes: trimmed } : {}),
        ...(hocInches != null ? { hocInches } : {}),
        ...(clippingBags != null ? { clippingBags } : {}),
        ...(normalizedTools ? { toolTypes: normalizedTools } : {}),
        ...(zoneIds && zoneIds.length > 0 ? { zoneIds } : {}),
        // Picker temp URIs; the repository copies them into app-owned storage.
        ...(beforePhotoUri ? { beforePhotoUri } : {}),
        ...(afterPhotoUri ? { afterPhotoUri } : {}),
      });

      // Best-effort provenance captures, fire-and-forget: the save is already
      // durable above. Deliberately NOT awaited — no capture failure may block,
      // delay, or error a save. Timer flow only.
      void captureWeatherForMow(saved.id);
      void captureActivityForMow(saved);

      // Once they've logged a few mows but still have no lawn, nudge them once
      // to trace it (unlocks area/efficiency stats). Skippable, shown at most
      // once — dismissing it here means it never returns.
      const [mows, dismissed] = await Promise.all([
        mowRepository.listMows(),
        isThirdMowPromptDismissed(),
      ]);
      if (
        shouldPromptAfterMow({
          mowCount: mows.length,
          hasBoundary: hasLawn(property.zones),
          dismissed,
        })
      ) {
        await dismissThirdMowPrompt();
        Alert.alert(
          'Trace your lawn?',
          'Trace your lawn once to unlock area and efficiency stats.',
          [
            {
              text: 'Not now',
              style: 'cancel',
              // popTo, not navigate: navigate would push a SECOND Tabs route.
              onPress: () => navigation.popTo('Tabs', { screen: 'Log' }),
            },
            {
              text: 'Trace lawn',
              onPress: () =>
                navigation.replace('LawnDraw', {
                  propertyId: property.id,
                  mode: 'create',
                }),
            },
          ],
        );
        return;
      }

      // End the mow flow: pop back to the EXISTING tabs route and land on the
      // Log tab. (navigate would push a second Tabs route on top of SaveMow.)
      navigation.popTo('Tabs', { screen: 'Log' });
    } catch {
      setSaving(false);
      Alert.alert('Could not save mow', 'Please try again.');
    }
  }, [saving, notes, hocInches, clippingBags, toolTypes, selectedZoneIds, zones, beforePhotoUri, afterPhotoUri, draft, navigation]);

  const handleDiscard = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // A sub-floor active duration is usually a timer mis-tap, so soft-confirm
  // before saving rather than block — a genuinely quick pass still saves
  // untouched. The copy distinguishes a mostly-paused mow (long wall-clock, little
  // active time) from a genuinely quick one, using the wall-clock span the draft
  // already carries (endedAt - startedAt, pauses included). Timer flow only;
  // editing an existing mow (MowDetailScreen) never gates.
  const handleSave = useCallback(() => {
    if (needsShortMowConfirmation(draft.durationSeconds)) {
      const wallclockSeconds = Math.max(
        0,
        Math.floor((draft.endedAt - draft.startedAt) / 1000),
      );
      Alert.alert(
        shortMowConfirmationTitle(draft.durationSeconds, wallclockSeconds),
        undefined,
        [
          { text: 'Save anyway', onPress: () => void performSave() },
          { text: 'Discard', style: 'destructive', onPress: handleDiscard },
        ],
      );
      return;
    }
    void performSave();
  }, [draft, performSave, handleDiscard]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Date</Text>
        <Text style={styles.fieldValue}>{formatMowDate(draft.startedAt)}</Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Duration</Text>
        <Text style={[styles.fieldValue, styles.duration]}>
          {formatDuration(draft.durationSeconds)}
        </Text>
      </View>

      {/* Zone coverage — only for multi-zone lawns; a one-choice chooser is
          noise (single-zone suppression). All selected = whole lawn. */}
      {zones.length >= 2 && (
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Zones covered</Text>
          <ZonePicker
            zones={zones}
            selectedIds={selectedZoneIds}
            onToggle={toggleZone}
            disabled={saving}
          />
        </View>
      )}

      <HocField value={hocInches} onChange={setHocInches} disabled={saving} />

      <BagsField
        value={clippingBags}
        seed={bagsSeed}
        onChange={setClippingBags}
        disabled={saving}
      />

      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Tools (optional)</Text>
        <ToolTypePicker
          selected={toolTypes}
          onToggle={toggleTool}
          disabled={saving}
          accessibilityLabel="Jobs done"
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Notes (optional)</Text>
        <TextInput
          style={styles.notesInput}
          value={notes}
          onChangeText={setNotes}
          placeholder="How did it go?"
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
          editable={!saving}
          accessibilityLabel="Mow notes"
        />
      </View>

      <PhotoSlots
        before={beforePhotoUri}
        after={afterPhotoUri}
        onChange={setPhoto}
        disabled={saving}
      />

      <Button
        label={saving ? 'Saving…' : 'Save'}
        variant="primary"
        fullWidth
        disabled={saving}
        onPress={handleSave}
      />

      <Button
        label="Discard"
        variant="pill"
        fullWidth
        disabled={saving}
        onPress={handleDiscard}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.xl,
    gap: spacing.xl,
    backgroundColor: colors.background,
    flexGrow: 1,
  },
  field: {
    gap: spacing.sm,
  },
  fieldLabel: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  fieldValue: {
    fontSize: typography.titleLarge,
    color: colors.ink,
  },
  duration: {
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
  notesInput: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.md,
    fontSize: typography.body,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
});
