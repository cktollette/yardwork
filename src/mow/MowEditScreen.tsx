import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker, {
  type DateTimePickerChangeEvent,
} from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import type { EquipmentType } from '../equipment/models';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import { formatDateField, formatTimeField, parseDateTimeField } from './datetimeField';
import HocField from './HocField';
import BagsField from './BagsField';
import ToolTypePicker from './ToolTypePicker';
import { JobPicker, LeafMethodPicker } from './JobPicker';
import { leafMethodsOf, sessionJob, type LeafMethod, type SessionJob } from './job';
import PhotoSlots, { type PhotoSlot } from './PhotoSlots';
import ZonePicker, { type PickerZone } from './ZonePicker';
import type { MowEdit } from './editMow';
import type { Mow } from './models';
import type { RootStackScreenProps } from './navigation';
import { colors, radii, spacing, typography } from '../theme';

/** Order-insensitive equality for two type lists. */
function sameTypes(a: EquipmentType[], b: EquipmentType[]): boolean {
  return a.length === b.length && a.every((t) => b.includes(t));
}

/** Order-insensitive equality for two leaf-method lists. */
function sameMethods(a: LeafMethod[], b: LeafMethod[]): boolean {
  return a.length === b.length && a.every((m) => b.includes(m));
}

type Props = RootStackScreenProps<'MowEdit'>;

/** True when a saved mow carries a height of cut or tools, which a leaf cleanup drops. */
function hasMowOnlyFields(mow: Mow): boolean {
  const hoc = typeof mow.hocInches === 'number' && Number.isFinite(mow.hocInches);
  const tools = Array.isArray(mow.toolTypes) && mow.toolTypes.length > 0;
  return hoc || tools;
}

/**
 * Edit or delete a single logged session, opened from Mow detail's `Edit`.
 * Laid out like Save mow: a card for when it happened and what it was, the
 * photo tiles, then the optional details. Date and time use native pickers;
 * duration is whole minutes. The pickers write into the same 'YYYY-MM-DD' /
 * 'HH:MM' string state the save path parses (parseDateTimeField), so the
 * stored format never changes. Only fields the user actually changes are sent
 * in the patch, so a date-only edit preserves the stored durationSeconds
 * exactly. Weather and activity are capture-only and are not shown here; the
 * read view shows them. All persistence goes through the repository.
 */
export default function MowEditScreen({ navigation, route }: Props) {
  const { mowId } = route.params;
  const insets = useSafeAreaInsets();
  // A failed first read shows the error state; Retry bumps the nonce.
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);

  const [mow, setMow] = useState<Mow | null | undefined>(undefined);
  const [dateField, setDateField] = useState('');
  const [timeField, setTimeField] = useState('');
  const [minutesField, setMinutesField] = useState('');
  const [notes, setNotes] = useState('');
  const [hocInches, setHocInches] = useState<number | undefined>(undefined);
  const [clippingBags, setClippingBags] = useState<number | undefined>(undefined);
  const [toolTypes, setToolTypes] = useState<EquipmentType[]>([]);
  const [job, setJob] = useState<SessionJob>('mow');
  const [leafMethods, setLeafMethods] = useState<LeafMethod[]>([]);
  const [beforePhotoUri, setBeforePhotoUri] = useState<string | undefined>(undefined);
  const [afterPhotoUri, setAfterPhotoUri] = useState<string | undefined>(undefined);
  const [zones, setZones] = useState<PickerZone[]>([]);
  const [selectedZoneIds, setSelectedZoneIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const setPhoto = useCallback((slot: PhotoSlot, uri: string | undefined) => {
    if (slot === 'before') setBeforePhotoUri(uri);
    else setAfterPhotoUri(uri);
  }, []);
  // The mow's job types as loaded, for diffing on save so an untouched selection
  // produces no patch.
  const initialToolsRef = useRef<EquipmentType[]>([]);
  // Zone selection is written ONLY on real user interaction: never from a
  // seeded-vs-stored diff. The seed is a tolerant projection (deleted refs
  // dropped), so it legitimately differs from what's stored; an untouched picker
  // must leave zoneIds byte-identical. Tolerance is read-time; writes need intent.
  const zonesDirtyRef = useRef(false);

  const toggleZone = useCallback((zoneId: string) => {
    zonesDirtyRef.current = true;
    setSelectedZoneIds((prev) =>
      prev.includes(zoneId) ? prev.filter((z) => z !== zoneId) : [...prev, zoneId],
    );
  }, []);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    const fail = (e: unknown) => {
      if (!active) return;
      setLoadFailed(true);
      if (__DEV__) console.warn(`[mow-edit] read failed: ${String(e)}`);
    };
    mowRepository.getMowById(mowId).then((loaded) => {
      if (!active) return;
      setMow(loaded);
      if (loaded) {
        setDateField(formatDateField(loaded.startedAt));
        setTimeField(formatTimeField(loaded.startedAt));
        setMinutesField(String(Math.round(loaded.durationSeconds / 60)));
        setNotes(loaded.notes ?? '');
        setHocInches(loaded.hocInches);
        setClippingBags(loaded.clippingBags);
        setBeforePhotoUri(loaded.beforePhotoUri);
        setAfterPhotoUri(loaded.afterPhotoUri);
        const loadedTools = loaded.toolTypes ?? [];
        setToolTypes(loadedTools);
        initialToolsRef.current = loadedTools;
        // Tolerant reads: a malformed job is a mow, unknown methods are dropped.
        setJob(sessionJob(loaded));
        setLeafMethods(leafMethodsOf(loaded));
        // Load the property's zones and seed the coverage selection. Tolerant:
        // absent zoneIds -> all selected (whole lawn); present -> those that still
        // exist; if every referenced zone is gone, fall back to all. This seed
        // is display-only: it never writes back unless the user interacts.
        propertyRepository.getById(loaded.propertyId).then((property) => {
          if (!active) return;
          const propZones = property?.zones ?? [];
          const existing = new Set(propZones.map((z) => z.id));
          const kept = loaded.zoneIds?.filter((id) => existing.has(id)) ?? [];
          const seeded =
            loaded.zoneIds == null || kept.length === 0
              ? propZones.map((z) => z.id) // whole lawn (or all refs deleted)
              : kept;
          setZones(propZones);
          setSelectedZoneIds(seeded);
          zonesDirtyRef.current = false; // seeding is not an edit
        }, fail);
      }
    }, fail);
    return () => {
      active = false;
    };
  }, [mowId, loadNonce]);

  const toggleTool = useCallback((type: EquipmentType) => {
    setToolTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  }, []);

  // The screen names the session by the job chosen on it, like Save mow does.
  // (Relabelling here keeps the bag count and only renames it: an edit fixes
  // a mislabel, where Save mow's switch starts a different entry.)
  const noun = job === 'leaf_cleanup' ? 'leaf cleanup' : 'mow';
  const Noun = job === 'leaf_cleanup' ? 'Leaf cleanup' : 'Mow';

  // The header names what is being edited, following the job chips.
  useEffect(() => {
    navigation.setOptions({ title: `Edit ${noun}` });
  }, [navigation, noun]);

  const toggleLeafMethod = useCallback((method: LeafMethod) => {
    setLeafMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method],
    );
  }, []);

  // Pickers write back into the same string state the text fields used, so the
  // save/diff path and the stored format are unchanged. Date mode only touches
  // the date part; time mode only the time part. onValueChange fires only on an
  // actual selection, so `selected` is always present (no dismiss guard needed).
  const onValueChangeDate = useCallback((_event: DateTimePickerChangeEvent, selected: Date) => {
    setDateField(formatDateField(selected.getTime()));
  }, []);
  const onValueChangeTime = useCallback((_event: DateTimePickerChangeEvent, selected: Date) => {
    setTimeField(formatTimeField(selected.getTime()));
  }, []);

  const handleSave = useCallback(async () => {
    if (!mow || busy) return;

    // Compare against the loaded values so unchanged fields stay out of the
    // patch (a date-only edit must not round the stored duration).
    const patch: MowEdit = {};

    const dateTouched =
      dateField !== formatDateField(mow.startedAt) || timeField !== formatTimeField(mow.startedAt);
    if (dateTouched) {
      const parsed = parseDateTimeField(dateField.trim(), timeField.trim());
      if (parsed === null) {
        Alert.alert('Check the date', 'Use YYYY-MM-DD and HH:MM (24-hour).');
        return;
      }
      patch.startedAt = parsed;
    }

    if (minutesField !== String(Math.round(mow.durationSeconds / 60))) {
      const minutes = Number(minutesField.trim());
      if (!Number.isFinite(minutes) || minutes <= 0) {
        Alert.alert('Check the duration', 'Enter a number of minutes greater than zero.');
        return;
      }
      patch.durationSeconds = Math.round(minutes * 60);
    }

    if (notes !== (mow.notes ?? '')) {
      patch.notes = notes;
    }

    // The job, only when it changed. applyMowEdit then drops the fields that
    // belong to the other job (height of cut and tools, or the methods).
    const isLeaf = job === 'leaf_cleanup';
    if (job !== sessionJob(mow)) {
      patch.job = job;
    }

    // Leaf methods: only on a leaf cleanup, and only when the selection changed.
    if (isLeaf && !sameMethods(leafMethods, leafMethodsOf(mow))) {
      patch.leafMethods = leafMethods;
    }

    // Only include HOC when it actually changed; an explicit undefined clears it.
    // Hidden (and so never sent) on a leaf cleanup.
    if (!isLeaf && hocInches !== mow.hocInches) {
      patch.hocInches = hocInches;
    }

    // Only include bags when it actually changed; undefined clears, 0 is a value.
    if (clippingBags !== mow.clippingBags) {
      patch.clippingBags = clippingBags;
    }

    // Only include tools when the selection actually changed (mows only).
    if (!isLeaf && !sameTypes(toolTypes, initialToolsRef.current)) {
      patch.toolTypes = toolTypes;
    }

    // Zone coverage: write ONLY if the user actually touched the picker (dirty).
    // Never from a seeded-vs-stored diff: the tolerant seed drops deleted-zone
    // refs, so it differs from storage whenever a referenced zone was removed;
    // an untouched picker must leave zoneIds byte-identical. All selected
    // collapses to absent (whole lawn), never a full-membership array.
    if (zonesDirtyRef.current) {
      const isAllZones = selectedZoneIds.length === zones.length;
      patch.zoneIds = isAllZones ? undefined : selectedZoneIds;
    }

    // Photo slots: include only a changed slot. A replace sends a fresh picker
    // temp URI (the repository copies it + deletes the old file); a clear sends
    // undefined; an unchanged slot is omitted. Compare against the loaded mow.
    if (beforePhotoUri !== mow.beforePhotoUri) {
      patch.beforePhotoUri = beforePhotoUri;
    }
    if (afterPhotoUri !== mow.afterPhotoUri) {
      patch.afterPhotoUri = afterPhotoUri;
    }

    if (Object.keys(patch).length === 0) {
      navigation.goBack(); // nothing changed
      return;
    }

    const commit = async () => {
      setBusy(true);
      try {
        await mowRepository.update(mow.id, patch);
        navigation.goBack();
      } catch {
        setBusy(false);
        Alert.alert("Couldn't save changes", 'Please check the values and try again.');
      }
    };

    // A mow changed to a leaf cleanup loses its height of cut and tools on
    // save (applyMowEdit drops them). Say so first when either is stored. No
    // confirm the other way: bags are kept, and methods are three taps back.
    if (patch.job === 'leaf_cleanup' && hasMowOnlyFields(mow)) {
      Alert.alert(
        'Change to leaf cleanup?',
        'This removes the height of cut and tools saved on this mow.',
        [
          { text: 'Keep as mow', style: 'cancel' },
          { text: 'Change', style: 'destructive', onPress: () => void commit() },
        ],
      );
      return;
    }

    await commit();
  }, [
    mow,
    busy,
    dateField,
    timeField,
    minutesField,
    notes,
    hocInches,
    clippingBags,
    toolTypes,
    job,
    leafMethods,
    selectedZoneIds,
    zones,
    beforePhotoUri,
    afterPhotoUri,
    navigation,
  ]);

  const handleDelete = useCallback(() => {
    if (!mow || busy) return;
    Alert.alert(`Delete this ${noun}?`, 'This permanently removes it from your log.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await mowRepository.delete(mow.id);
            // Leave the form AND the read view under it: that session is gone.
            navigation.pop(2);
          } catch {
            setBusy(false);
            Alert.alert(`Couldn't delete this ${noun}`, 'Please try again.');
          }
        },
      },
    ]);
  }, [mow, busy, navigation, noun]);

  if (loadFailed) {
    return <ErrorState onRetry={() => setLoadNonce((n) => n + 1)} />;
  }
  if (mow === undefined) return <View style={styles.screen} />;

  if (mow === null) {
    return (
      <View style={[styles.screen, styles.gone]}>
        <Text style={styles.goneText}>This mow is no longer in your log.</Text>
        <Button label="Back" variant="text" onPress={() => navigation.goBack()} />
      </View>
    );
  }

  const isLeaf = job === 'leaf_cleanup';
  const pickerValue = new Date(parseDateTimeField(dateField, timeField) ?? mow.startedAt);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      // Notes is the last row: let the scroll view make room for the keyboard.
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
    >
      <Card style={styles.rows}>
        <Eyebrow>WHEN</Eyebrow>

        <View style={[styles.row, styles.inline]}>
          <Text style={styles.rowLabel}>Date</Text>
          <DateTimePicker
            value={pickerValue}
            mode="date"
            display={Platform.OS === 'ios' ? 'compact' : 'default'}
            onValueChange={onValueChangeDate}
            testID="mow-date-picker"
            accessibilityLabel={`${Noun} date`}
          />
        </View>

        <View style={[styles.row, styles.rowRule, styles.inline]}>
          <Text style={styles.rowLabel}>Start time</Text>
          <DateTimePicker
            value={pickerValue}
            mode="time"
            display={Platform.OS === 'ios' ? 'compact' : 'default'}
            onValueChange={onValueChangeTime}
            testID="mow-time-picker"
            accessibilityLabel={`${Noun} start time`}
          />
        </View>

        <View style={[styles.row, styles.rowRule, styles.inline]}>
          <Text style={styles.rowLabel}>Duration</Text>
          <View style={styles.minutes}>
            <TextInput
              style={styles.minutesInput}
              value={minutesField}
              onChangeText={setMinutesField}
              keyboardType="number-pad"
              placeholder="40"
              placeholderTextColor={colors.textMuted}
              editable={!busy}
              selectTextOnFocus
              accessibilityLabel={`${Noun} duration in minutes`}
            />
            <Text style={styles.minutesUnit}>min</Text>
          </View>
        </View>

        {/* What the session was. Relabelling fixes a mislabel. */}
        <View style={[styles.row, styles.rowRule, styles.stacked]}>
          <Text style={styles.rowLabel}>Job</Text>
          <JobPicker selected={job} onChange={setJob} disabled={busy} />
        </View>
      </Card>

      <Card>
        <PhotoSlots
          before={beforePhotoUri}
          after={afterPhotoUri}
          onChange={setPhoto}
          disabled={busy}
        />
      </Card>

      <Card style={styles.rows}>
        <Eyebrow>OPTIONAL DETAILS</Eyebrow>

        {/* Height of cut is a mow's detail; a leaf cleanup has none. */}
        {!isLeaf && (
          <View style={styles.row}>
            <HocField value={hocInches} onChange={setHocInches} disabled={busy} />
          </View>
        )}

        <View style={[styles.row, !isLeaf && styles.rowRule]}>
          <BagsField
            value={clippingBags}
            onChange={setClippingBags}
            disabled={busy}
            contents={isLeaf ? 'leaves' : 'clippings'}
          />
        </View>

        {isLeaf ? (
          <View style={[styles.row, styles.rowRule, styles.stacked]}>
            <Text style={styles.rowLabel}>Method</Text>
            <LeafMethodPicker selected={leafMethods} onToggle={toggleLeafMethod} disabled={busy} />
          </View>
        ) : (
          <View style={[styles.row, styles.rowRule, styles.stacked]}>
            <Text style={styles.rowLabel}>Tools</Text>
            <ToolTypePicker
              selected={toolTypes}
              onToggle={toggleTool}
              disabled={busy}
              accessibilityLabel="Jobs done"
            />
          </View>
        )}

        {/* Zone coverage: multi-zone lawns only (single-zone suppression). */}
        {zones.length >= 2 && (
          <View style={[styles.row, styles.rowRule, styles.stacked]}>
            <Text style={styles.rowLabel}>Zones covered</Text>
            <ZonePicker
              zones={zones}
              selectedIds={selectedZoneIds}
              onToggle={toggleZone}
              disabled={busy}
            />
          </View>
        )}

        <View style={[styles.row, styles.rowRule, styles.stacked]}>
          <Text style={styles.rowLabel}>Notes</Text>
          <TextInput
            style={styles.notesInput}
            value={notes}
            onChangeText={setNotes}
            placeholder="How did it go?"
            placeholderTextColor={colors.textMuted}
            multiline
            textAlignVertical="top"
            editable={!busy}
            accessibilityLabel={`${Noun} notes`}
          />
        </View>
      </Card>

      <View style={styles.actions}>
        <Button
          label={busy ? 'Saving...' : 'Save changes'}
          variant="primary"
          fullWidth
          disabled={busy}
          onPress={handleSave}
        />
        <Pressable
          onPress={handleDelete}
          disabled={busy}
          style={({ pressed }) => [styles.delete, (pressed || busy) && styles.dim]}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
        >
          <Text style={styles.deleteText}>{`Delete ${noun}`}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const ROW_PADDING = 14;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    flexGrow: 1,
  },
  gone: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  goneText: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  // The last row's own padding supplies the rest of the card's bottom padding.
  rows: { paddingBottom: CARD_PADDING - ROW_PADDING },
  row: { paddingVertical: ROW_PADDING },
  rowRule: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    // Compact pickers and the minutes field are taller than a line of text.
    paddingVertical: ROW_PADDING - 4,
    minHeight: 52,
  },
  stacked: { gap: spacing.md },
  rowLabel: { fontSize: typography.body, color: colors.ink },
  minutes: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  minutesInput: {
    minWidth: 64,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    fontSize: typography.body,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  minutesUnit: { fontSize: typography.body, color: colors.textSecondary },
  notesInput: {
    minHeight: 72,
    padding: 0,
    fontSize: typography.body,
    lineHeight: 22,
    color: colors.ink,
  },
  actions: { gap: spacing.xs },
  // The red text action, on the Button's 50 tall shape.
  delete: { height: 50, alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: colors.destructive, fontSize: typography.body, fontWeight: '600' },
  dim: { opacity: 0.6 },
});
