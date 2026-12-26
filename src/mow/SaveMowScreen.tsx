import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import Eyebrow from '../components/Eyebrow';
import type { EquipmentType } from '../equipment/models';
import { coverageSummary } from '../lawn/zones';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import { formatDuration, formatMowDayHeading } from './format';
import HocField from './HocField';
import { mostRecentHoc } from './hoc';
import BagsField from './BagsField';
import PreEmergentFields, { rateInvalid, type PreEmergentFormState } from './PreEmergentFields';
import { buildPreEmergent, DEFAULT_RATE_UNIT, parseRate } from './preEmergent';
import { mostRecentBags } from './bags';
import type { Mow, Zone } from './models';
import { JobPicker, LeafMethodPicker } from './JobPicker';
import {
  jobNoun,
  jobTitle,
  normalizeLeafMethods,
  sessionJob,
  type LeafMethod,
  type SessionJob,
} from './job';
import ToolTypePicker from './ToolTypePicker';
import { mostRecentToolTypes, normalizeToolTypes } from './tools';
import PhotoSlots, { type PhotoSlot } from './PhotoSlots';
import ZonePicker from './ZonePicker';
import { needsShortMowConfirmation, shortMowConfirmationTitle } from './mowValidation';
import WhenFields from './WhenFields';
import { buildManualDraft, fieldsFromDraft, shouldCaptureWeather } from './pastMow';
import type { DraftMow } from './timer';
import { captureWeatherForMow, MAX_CAPTURE_AGE_MS } from '../weather/captureWeatherForMow';
import { captureActivityForMow } from '../activity/captureActivityForMow';
import { analytics, mowSavedEvent } from '../analytics';
import type { RootStackScreenProps } from './navigation';
import { colors, spacing, typography } from '../theme';
import { syncReportFromLog } from '../report/syncReportFromLog';

type Props = RootStackScreenProps<'SaveMow'>;

/**
 * Shown when the timer stops. Three cards: the summary (date, duration, and
 * coverage, read-only, then the job: Mow or Leaf cleanup), the before/after
 * photos, and the optional details. A session logged by hand (`manual`: Log a
 * past mow, or a recovered unfinished mow) swaps the summary for a `WHEN` card
 * with the date, start time, and duration editable, like Mow edit. A leaf cleanup drops the height of cut row
 * and swaps the tools row for its methods; everything else is shared.
 * Save persists via the repository (auto-creating the default Property) and
 * moves on to Mow saved; Discard drops the mow.
 */
export default function SaveMowScreen({ navigation, route }: Props) {
  const { draft, manual = false } = route.params;
  const insets = useSafeAreaInsets();
  // Hand entry: the WHEN fields, seeded from the draft (an empty duration when
  // it has none). Unused on the timer path.
  const [initialWhen] = useState(() => fieldsFromDraft(draft));
  const [dateField, setDateField] = useState(initialWhen.dateField);
  const [timeField, setTimeField] = useState(initialWhen.timeField);
  const [minutesField, setMinutesField] = useState(initialWhen.minutesField);
  const [notes, setNotes] = useState('');
  const [hocInches, setHocInches] = useState<number | undefined>(
    draft.hocInches ?? undefined,
  );
  // Clippings bags starts UNSET and never auto-fills (bags are the exception per
  // mow, not the norm). `bagsSeed` (derived below) is the last-entered count so
  // the "Add bags" affordance can seed-on-tap; the field stays undefined until
  // tapped.
  const [clippingBags, setClippingBags] = useState<number | undefined>(undefined);
  const [toolTypes, setToolTypes] = useState<EquipmentType[]>([]);
  // The job always opens on Mow and is never seeded from the last session: a
  // mow mislabelled as a leaf cleanup silently leaves the mow stats.
  const [job, setJob] = useState<SessionJob>('mow');
  const [leafMethods, setLeafMethods] = useState<LeafMethod[]>([]);
  // A pre-emergent's product, rate, and watered in. Kept while the job
  // changes (the switch-back rule); written only on a pre-emergent.
  const [preEmergent, setPreEmergent] = useState<PreEmergentFormState>({
    product: '',
    rateText: '',
    unit: DEFAULT_RATE_UNIT,
    wateredIn: undefined,
  });
  // The log as read for the prefills, kept so the bags seed can follow the job.
  const [history, setHistory] = useState<Mow[]>([]);
  // A Before photo taken on the Mow tab (D-113) arrives already staged in the
  // photo store and fills the Before tile.
  const [beforePhotoUri, setBeforePhotoUri] = useState<string | undefined>(draft.beforePhotoUri);
  // The staged file is this form's to settle: a save that keeps it adopts it,
  // and leaving any other way (Discard, back, a replaced photo) deletes it, so
  // no file is left behind in the store.
  const stagedRef = useRef(draft.beforePhotoUri);
  const settledRef = useRef(false);
  const unmountedRef = useRef(false);
  const releaseStaged = useCallback(() => {
    if (!stagedRef.current) return;
    mowRepository.releaseStagedPhoto(stagedRef.current).catch((e: unknown) => {
      if (__DEV__) console.warn(`[save-mow] could not delete a staged photo: ${String(e)}`);
    });
  }, []);
  useEffect(
    () => () => {
      unmountedRef.current = true;
      // A save still in flight (a swipe back mid-save) settles it itself.
      if (settledRef.current || savingRef.current) return;
      releaseStaged();
    },
    [releaseStaged],
  );
  const [afterPhotoUri, setAfterPhotoUri] = useState<string | undefined>(undefined);
  // Lawn zones + the coverage selection (all selected by default = whole lawn).
  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedZoneIds, setSelectedZoneIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  // `saving` only disables the button on the NEXT render; this ref closes the
  // gap synchronously so two presses in one frame cannot write two mows.
  const savingRef = useRef(false);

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
        // A height of cut set on the Before you mow card wins over the last mow's.
        // Cleared there (null) stays unset.
        setHocInches(
          draft.hocInches === null ? undefined : (draft.hocInches ?? mostRecentHoc(mows)),
        );
        setHistory(mows);
        setToolTypes(mostRecentToolTypes(mows) ?? []);
        // Every zone selected by default = whole lawn (collapses to absent on save).
        setZones(property.zones);
        setSelectedZoneIds(property.zones.map((z) => z.id));
      },
      (e) => {
        // The prefills are a convenience: the form stays usable (and saves a
        // whole-lawn mow) without them. Not shown, but never silent.
        if (__DEV__) console.warn(`[save-mow] prefill read failed: ${String(e)}`);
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

  const toggleLeafMethod = useCallback((method: LeafMethod) => {
    setLeafMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method],
    );
  }, []);

  // Switching the job clears a bag count that was entered for the other one:
  // bags of leaves and bags of clippings are different numbers.
  const changeJob = useCallback((next: SessionJob) => {
    setJob(next);
    setClippingBags(undefined);
  }, []);

  const isLeaf = job === 'leaf_cleanup';
  const isPre = job === 'pre_emergent';
  const noun = jobNoun(job);
  // A rate that does not parse blocks Save until it is fixed or cleared.
  const blocked = isPre && rateInvalid(preEmergent.rateText);
  // Seed-on-tap from the last session of the SAME job, so a leaf cleanup's bag
  // count never seeds a mow's (or the reverse).
  const bagsSeed = mostRecentBags(history.filter((m) => sessionJob(m) === job));

  const performSave = useCallback(
    async (session: DraftMow) => {
      if (savingRef.current) return;
      savingRef.current = true;
      setSaving(true);
      try {
        // Every mow needs a Property (D-005); create the default on first save.
        const property = await propertyRepository.getOrCreateDefault();
        const trimmed = notes.trim();
        const normalizedTools = normalizeToolTypes(toolTypes);
        const normalizedMethods = normalizeLeafMethods(leafMethods);
        // Height of cut and tools describe a mow; methods describe a leaf
        // cleanup; product, rate, and watered in describe a pre-emergent, which
        // has no bags. Only the chosen job's fields are written (the other side
        // may still hold a prefill or an earlier selection).
        const details = isPre
          ? buildPreEmergent({
              product: preEmergent.product,
              rate: parseRate(preEmergent.rateText),
              unit: preEmergent.unit,
              wateredIn: preEmergent.wateredIn,
            })
          : undefined;
        const jobFields = isPre
          ? { job: 'pre_emergent' as const, ...(details ? { preEmergent: details } : {}) }
          : isLeaf
            ? {
                job: 'leaf_cleanup' as const,
                ...(normalizedMethods ? { leafMethods: normalizedMethods } : {}),
              }
            : {
                ...(hocInches != null ? { hocInches } : {}),
                ...(normalizedTools ? { toolTypes: normalizedTools } : {}),
              };
        // "All zones selected" collapses to absent (whole lawn), never a
        // full-membership array (that would be snapshotting; see models.ts). A
        // strict subset is stored explicitly.
        const isAllZones = selectedZoneIds.length === zones.length;
        const zoneIds = isAllZones ? undefined : selectedZoneIds;
        const saved = await mowRepository.saveMow({
          propertyId: property.id,
          startedAt: session.startedAt,
          endedAt: session.endedAt,
          durationSeconds: session.durationSeconds,
          ...(trimmed ? { notes: trimmed } : {}),
          ...jobFields,
          ...(clippingBags != null && !isPre ? { clippingBags } : {}),
          ...(zoneIds && zoneIds.length > 0 ? { zoneIds } : {}),
          // Checked on the Before you mow card (D-117); never edited here.
          ...(draft.checks && draft.checks.length > 0 ? { checks: draft.checks } : {}),
          // Picker temp URIs; the repository copies them into app-owned storage
          // (a Before photo staged on the Mow tab is already there and adopted).
          ...(beforePhotoUri ? { beforePhotoUri } : {}),
          ...(afterPhotoUri ? { afterPhotoUri } : {}),
        });
        // Saved: the staged Before photo is adopted, or (replaced or removed
        // on this form) no longer needed.
        settledRef.current = true;
        if (saved.beforePhotoUri !== stagedRef.current) releaseStaged();

        // Best-effort provenance captures, fire-and-forget: the save is already
        // durable above. Deliberately NOT awaited: no capture failure may block,
        // delay, or error a save. Weather is today's conditions, so a session
        // logged by hand gets it only if it just ended.
        if (shouldCaptureWeather(manual, saved.endedAt, Date.now(), MAX_CAPTURE_AGE_MS)) {
          void captureWeatherForMow(saved.id);
        }
        void captureActivityForMow(saved);
        // The Yard Report notification follows this month's mow count (D-120).
        void syncReportFromLog();
        // Anonymous usage event: counts and categories only, never the record.
        analytics.track(mowSavedEvent(saved));

        // The flow ends on the celebration step. `replace`, so Mow saved takes
        // this form's place in the stack: there is no way back to a form whose
        // mow is already saved. (The one-time "Trace your lawn?" nudge now fires
        // from Mow saved's Done.)
        navigation.replace('MowSaved', { mowId: saved.id });
      } catch {
        savingRef.current = false;
        // The form was left while this save ran: nobody will retry it.
        if (unmountedRef.current) {
          releaseStaged();
          return;
        }
        setSaving(false);
        Alert.alert(`Could not save ${noun}`, 'Please try again.');
      }
    },
    [
      notes,
      hocInches,
      clippingBags,
      toolTypes,
      isLeaf,
      isPre,
      noun,
      preEmergent,
      leafMethods,
      selectedZoneIds,
      zones,
      beforePhotoUri,
      afterPhotoUri,
      manual,
      navigation,
      releaseStaged,
    ],
  );

  const handleDiscard = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // A sub-floor active duration is usually a timer mis-tap, so soft-confirm
  // before saving rather than block: a genuinely quick pass still saves
  // untouched. The copy distinguishes a mostly-paused mow (long wall-clock, little
  // active time) from a genuinely quick one, using the wall-clock span the draft
  // already carries (endedAt - startedAt, pauses included). Timer flow only;
  // editing an existing mow (MowDetailScreen) never gates. A session logged by
  // hand is checked instead (a date, a duration of 1 minute or more, ended by
  // now) and saves with no confirm: its minutes were typed, not mis-tapped.
  const handleSave = useCallback(() => {
    if (blocked) return;
    if (manual) {
      // A recovered draft saved untouched keeps its own times: the fields drop
      // its seconds, round its duration, and cannot hold its paused time.
      if (
        dateField === initialWhen.dateField &&
        timeField === initialWhen.timeField &&
        minutesField === initialWhen.minutesField &&
        draft.durationSeconds > 0 &&
        initialWhen.minutesField !== ''
      ) {
        void performSave(draft);
        return;
      }
      const result = buildManualDraft({ dateField, timeField, minutesField }, Date.now());
      if (!result.ok) {
        Alert.alert(result.title, result.message);
        return;
      }
      void performSave(result.draft);
      return;
    }
    if (needsShortMowConfirmation(draft.durationSeconds)) {
      const wallclockSeconds = Math.max(0, Math.floor((draft.endedAt - draft.startedAt) / 1000));
      Alert.alert(
        shortMowConfirmationTitle(draft.durationSeconds, wallclockSeconds, job),
        undefined,
        [
          { text: 'Save anyway', onPress: () => void performSave(draft) },
          { text: 'Discard', style: 'destructive', onPress: handleDiscard },
        ],
      );
      return;
    }
    void performSave(draft);
  }, [
    blocked,
    manual,
    dateField,
    timeField,
    minutesField,
    initialWhen,
    draft,
    job,
    performSave,
    handleDiscard,
  ]);

  // Summary meta follows the live zone selection; null with no lawn drawn.
  const coverage = coverageSummary(zones, selectedZoneIds);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      // Notes is the last row: let the scroll view make room for the keyboard.
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
    >
      {manual ? (
        <Card style={styles.details}>
          <Eyebrow>WHEN</Eyebrow>
          <WhenFields
            dateField={dateField}
            timeField={timeField}
            minutesField={minutesField}
            onDateField={setDateField}
            onTimeField={setTimeField}
            onMinutesField={setMinutesField}
            fallbackMs={draft.startedAt}
            noun={jobTitle(job)}
            disabled={saving}
            maximumDate={new Date()}
          />
          <View style={[styles.row, styles.rowRule, styles.stacked]}>
            <Text style={styles.rowLabel}>Job</Text>
            <JobPicker selected={job} onChange={changeJob} disabled={saving} />
          </View>
        </Card>
      ) : (
        <Card>
          <Eyebrow>{formatMowDayHeading(draft.startedAt)}</Eyebrow>
          <Text style={styles.duration} numberOfLines={1} adjustsFontSizeToFit>
            {formatDuration(draft.durationSeconds)}
          </Text>
          {coverage !== null && (
            <Text style={styles.meta} testID="save-mow-meta">
              {coverage}
            </Text>
          )}
          {/* What the session was. Always one chosen, Mow by default. */}
          <View style={styles.job}>
            <JobPicker selected={job} onChange={changeJob} disabled={saving} />
          </View>
        </Card>
      )}

      <Card>
        <PhotoSlots
          before={beforePhotoUri}
          after={afterPhotoUri}
          onChange={setPhoto}
          disabled={saving}
          referenceContext={{ startedAt: draft.startedAt }}
        />
      </Card>

      <Card style={styles.details}>
        <Eyebrow>OPTIONAL DETAILS</Eyebrow>

        {isPre ? (
          <PreEmergentFields value={preEmergent} onChange={setPreEmergent} disabled={saving} />
        ) : (
          <>
            {/* Height of cut is a mow's detail; a leaf cleanup has none. */}
            {!isLeaf && (
              <View style={styles.row}>
                <HocField value={hocInches} onChange={setHocInches} disabled={saving} />
              </View>
            )}

            <View style={[styles.row, !isLeaf && styles.rowRule]}>
              <BagsField
                value={clippingBags}
                seed={bagsSeed}
                onChange={setClippingBags}
                disabled={saving}
                contents={isLeaf ? 'leaves' : 'clippings'}
              />
            </View>

            {isLeaf ? (
              <View style={[styles.row, styles.rowRule, styles.stacked]}>
                <Text style={styles.rowLabel}>Method</Text>
                <LeafMethodPicker
                  selected={leafMethods}
                  onToggle={toggleLeafMethod}
                  disabled={saving}
                />
              </View>
            ) : (
              <View style={[styles.row, styles.rowRule, styles.stacked]}>
                <Text style={styles.rowLabel}>Tools</Text>
                <ToolTypePicker
                  selected={toolTypes}
                  onToggle={toggleTool}
                  disabled={saving}
                  accessibilityLabel="Jobs done"
                />
              </View>
            )}
          </>
        )}

        {/* Zone coverage: only for multi-zone lawns; a one-choice chooser is
            noise (single-zone suppression). All selected = whole lawn. */}
        {zones.length >= 2 && (
          <View style={[styles.row, styles.rowRule, styles.stacked]}>
            <Text style={styles.rowLabel}>Zones covered</Text>
            <ZonePicker
              zones={zones}
              selectedIds={selectedZoneIds}
              onToggle={toggleZone}
              disabled={saving}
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
            editable={!saving}
            accessibilityLabel={`${jobTitle(job)} notes`}
          />
        </View>
      </Card>

      <View style={styles.actions}>
        <Button
          label={saving ? 'Saving...' : `Save ${noun}`}
          variant="primary"
          fullWidth
          disabled={saving || blocked}
          onPress={handleSave}
        />
        <Button
          label="Discard"
          variant="text"
          fullWidth
          disabled={saving}
          onPress={handleDiscard}
        />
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
  duration: {
    fontSize: typography.heroValue,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    marginTop: spacing.xs,
  },
  meta: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
    marginTop: 2,
  },
  job: { marginTop: spacing.md },
  // The last row's own padding supplies the rest of the card's bottom padding.
  details: { paddingBottom: CARD_PADDING - ROW_PADDING },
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
});
