import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import type { EquipmentType } from '../equipment/models';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import { formatDateField, formatTimeField, parseDateTimeField } from './datetimeField';
import HocField from './HocField';
import WhenFields from './WhenFields';
import BagsField from './BagsField';
import ToolTypePicker from './ToolTypePicker';
import { JobPicker, LeafMethodPicker } from './JobPicker';
import {
  jobNoun,
  jobTitle,
  leafMethodsOf,
  sessionJob,
  type LeafMethod,
  type SessionJob,
} from './job';
import PreEmergentFields, { rateInvalid, type PreEmergentFormState } from './PreEmergentFields';
import {
  buildPreEmergent,
  DEFAULT_RATE_UNIT,
  hasPreEmergentFields,
  parseRate,
  preEmergentOf,
  type PreEmergentDetails,
} from './preEmergent';
import PhotoSlots, { type PhotoSlot } from './PhotoSlots';
import ZonePicker, { type PickerZone } from './ZonePicker';
import type { MowEdit } from './editMow';
import type { Mow } from './models';
import type { RootStackScreenProps } from './navigation';
import { colors, spacing, typography } from '../theme';
import { syncReportFromLog } from '../report/syncReportFromLog';

/** Order-insensitive equality for two type lists. */
function sameTypes(a: EquipmentType[], b: EquipmentType[]): boolean {
  return a.length === b.length && a.every((t) => b.includes(t));
}

/** Order-insensitive equality for two leaf-method lists. */
function sameMethods(a: LeafMethod[], b: LeafMethod[]): boolean {
  return a.length === b.length && a.every((m) => b.includes(m));
}

type Props = RootStackScreenProps<'MowEdit'>;

/** True when a saved mow carries a height of cut or tools, which any other job drops. */
function hasMowOnlyFields(mow: Mow): boolean {
  const hoc = typeof mow.hocInches === 'number' && Number.isFinite(mow.hocInches);
  const tools = Array.isArray(mow.toolTypes) && mow.toolTypes.length > 0;
  return hoc || tools;
}

/** The form state for a stored session's pre-emergent details. */
function preEmergentForm(details: PreEmergentDetails): PreEmergentFormState {
  return {
    product: details.product ?? '',
    rateText: details.rate ? String(details.rate.value) : '',
    unit: details.rate?.unit ?? DEFAULT_RATE_UNIT,
    wateredIn: details.wateredIn,
  };
}

/** Order-sensitive equality of two stored detail objects (both normalized). */
function sameDetails(
  a: PreEmergentDetails | undefined,
  b: PreEmergentDetails | undefined,
): boolean {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

/**
 * What a job change would drop from the stored session, as the confirm says
 * it, or null when nothing stored is lost (docs/design/pre-emergent.md, Mow
 * edit). Leaf methods are not confirmed: they are three taps back.
 */
export function jobChangeConfirm(
  mow: Mow,
  to: SessionJob,
): { title: string; body: string; keep: string } | null {
  const from = sessionJob(mow);
  if (from === to) return null;
  if (from === 'pre_emergent') {
    return hasPreEmergentFields(mow)
      ? {
          title: 'Change job?',
          body: 'This drops the product, rate, and watered in from this session.',
          keep: 'Cancel',
        }
      : null;
  }
  const mowFields = from === 'mow' && hasMowOnlyFields(mow);
  const bags =
    to === 'pre_emergent' &&
    typeof mow.clippingBags === 'number' &&
    Number.isFinite(mow.clippingBags);
  if (!mowFields && !bags) return null;
  const lost = mowFields
    ? bags
      ? 'the height of cut, tools, and bag count'
      : 'the height of cut and tools'
    : 'the bag count';
  return {
    title: `Change to ${jobNoun(to)}?`,
    body: `This removes ${lost} saved on this ${jobNoun(from)}.`,
    keep: `Keep as ${jobNoun(from)}`,
  };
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
  const [preEmergent, setPreEmergent] = useState<PreEmergentFormState>(preEmergentForm({}));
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
        setPreEmergent(preEmergentForm(preEmergentOf(loaded)));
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
  const noun = jobNoun(job);
  const Noun = jobTitle(job);
  // A rate that does not parse blocks Save until it is fixed or cleared.
  const blocked = job === 'pre_emergent' && rateInvalid(preEmergent.rateText);

  // The header names what is being edited, following the job chips.
  useEffect(() => {
    navigation.setOptions({ title: `Edit ${noun}` });
  }, [navigation, noun]);

  const toggleLeafMethod = useCallback((method: LeafMethod) => {
    setLeafMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method],
    );
  }, []);

  const handleSave = useCallback(async () => {
    if (!mow || busy || blocked) return;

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
    // belong to the other job (height of cut and tools, the methods, or the
    // pre-emergent's details and bags).
    const isLeaf = job === 'leaf_cleanup';
    const isMow = job === 'mow';
    if (job !== sessionJob(mow)) {
      patch.job = job;
    }

    // Leaf methods: only on a leaf cleanup, and only when the selection changed.
    if (isLeaf && !sameMethods(leafMethods, leafMethodsOf(mow))) {
      patch.leafMethods = leafMethods;
    }

    // Pre-emergent details: only on a pre-emergent, and only when they changed.
    if (job === 'pre_emergent') {
      const details = buildPreEmergent({
        product: preEmergent.product,
        rate: parseRate(preEmergent.rateText),
        unit: preEmergent.unit,
        wateredIn: preEmergent.wateredIn,
      });
      const stored = preEmergentOf(mow);
      if (!sameDetails(details, Object.keys(stored).length > 0 ? stored : undefined)) {
        patch.preEmergent = details;
      }
    }

    // Only include HOC when it actually changed; an explicit undefined clears it.
    // Hidden (and so never sent) on any job but a mow.
    if (isMow && hocInches !== mow.hocInches) {
      patch.hocInches = hocInches;
    }

    // Only include bags when it actually changed; undefined clears, 0 is a value.
    if (clippingBags !== mow.clippingBags) {
      patch.clippingBags = clippingBags;
    }

    // Only include tools when the selection actually changed (mows only).
    if (isMow && !sameTypes(toolTypes, initialToolsRef.current)) {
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
        // A date or job change can move this month's mow count (D-120).
        void syncReportFromLog();
        navigation.goBack();
      } catch {
        setBusy(false);
        Alert.alert("Couldn't save changes", 'Please check the values and try again.');
      }
    };

    // A job change that drops stored fields (applyMowEdit drops them on save)
    // says so first: a mow's height of cut and tools, a bag count going to a
    // pre-emergent, or a pre-emergent's product, rate, and watered in.
    const confirm = patch.job !== undefined ? jobChangeConfirm(mow, patch.job) : null;
    if (confirm) {
      Alert.alert(confirm.title, confirm.body, [
        { text: confirm.keep, style: 'cancel' },
        { text: 'Change', style: 'destructive', onPress: () => void commit() },
      ]);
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
    preEmergent,
    blocked,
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
            void syncReportFromLog();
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

        <WhenFields
          dateField={dateField}
          timeField={timeField}
          minutesField={minutesField}
          onDateField={setDateField}
          onTimeField={setTimeField}
          onMinutesField={setMinutesField}
          fallbackMs={mow.startedAt}
          noun={Noun}
          disabled={busy}
        />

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
          referenceContext={{ sessionId: mowId, startedAt: mow?.startedAt }}
        />
      </Card>

      <Card style={styles.rows}>
        <Eyebrow>OPTIONAL DETAILS</Eyebrow>

        {job === 'pre_emergent' ? (
          <PreEmergentFields value={preEmergent} onChange={setPreEmergent} disabled={busy} />
        ) : (
          <>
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
                <LeafMethodPicker
                  selected={leafMethods}
                  onToggle={toggleLeafMethod}
                  disabled={busy}
                />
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
          </>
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
          disabled={busy || blocked}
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
  stacked: { gap: spacing.md },
  rowLabel: { fontSize: typography.body, color: colors.ink },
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
