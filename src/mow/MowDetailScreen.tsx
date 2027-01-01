import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/Button';
import Card from '../components/Card';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import Pill from '../components/Pill';
import StatRow from '../components/StatRow';
import { useAsyncResource } from '../components/useAsyncResource';
import LawnArt from '../lawn/LawnArt';
import ShareCardModal from '../share/ShareCardModal';
import { buildShareCardModel, type ShareCardModel } from '../share/shareCardModel';
import { colors, radii, spacing, typography } from '../theme';
import { mowRepository, propertyRepository } from './asyncStorageRepositories';
import type { Mow, Zone } from './models';
import { buildMowDetailModel } from './mowDetailModel';
import { isPreEmergent } from './job';
import { isSeasonOpener } from './seasonOpener';
import type { RootStackScreenProps } from './navigation';

type Props = RootStackScreenProps<'MowDetail'>;

type PhotoSide = 'before' | 'after';
const SIDE_LABEL: Record<PhotoSide, string> = { before: 'Before', after: 'After' };

const PHOTO_HEIGHT = 220;
const ART_HEIGHT = 150;

/**
 * The photo hero. With both photos it carries a `Before` / `After` toggle and
 * opens on After (the result); with one it shows that photo under a tag naming
 * it. A photo whose file fails to load is reported up so the screen can fall
 * back, never left as a blank block.
 */
function PhotoHero({
  before,
  after,
  onError,
}: {
  before: string | null;
  after: string | null;
  onError: (uri: string) => void;
}) {
  const [side, setSide] = useState<PhotoSide>('after');
  const both = before !== null && after !== null;
  const shown: PhotoSide = both ? side : after !== null ? 'after' : 'before';
  const uri = (shown === 'after' ? after : before) as string;

  return (
    <View style={styles.photoHero}>
      <Image
        source={{ uri }}
        style={styles.photo}
        accessibilityLabel={`${SIDE_LABEL[shown]} photo`}
        onError={() => onError(uri)}
        testID="mow-detail-photo"
      />
      {both ? (
        <View style={styles.toggle} accessibilityRole="tablist">
          {(['before', 'after'] as PhotoSide[]).map((option) => {
            const selected = option === shown;
            return (
              <Pressable
                key={option}
                onPress={() => setSide(option)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${SIDE_LABEL[option]} photo`}
                hitSlop={6}
                style={[styles.toggleOption, selected && styles.toggleOptionSelected]}
              >
                <Text style={[styles.toggleLabel, selected && styles.toggleLabelSelected]}>
                  {SIDE_LABEL[option]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.photoTag}>
          <Text style={styles.photoTagLabel}>{SIDE_LABEL[shown]}</Text>
        </View>
      )}
    </View>
  );
}

/** One row of the details card: a label on the left, its content on the right. */
function DetailRow({
  label,
  first,
  children,
}: {
  label: string;
  first: boolean;
  children: ReactNode;
}) {
  return (
    <View style={[styles.detailRow, !first && styles.rule]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={styles.detailValue}>{children}</View>
    </View>
  );
}

/**
 * Mow detail, read first: the photo (or the lawn this session covered), the
 * time as the hero number, the stats that exist, and the details that exist.
 * `Edit` in the header opens the edit form (MowEditScreen); `Share` is the one
 * filled button. Reads go through the repositories and reload on focus, so the
 * view is current after an edit. Every string comes from buildMowDetailModel.
 */
export default function MowDetailScreen({ navigation, route }: Props) {
  const { mowId } = route.params;
  const insets = useSafeAreaInsets();
  const [shareModel, setShareModel] = useState<ShareCardModel | null>(null);
  // Photos whose file would not load. They are treated as absent.
  const [failedUris, setFailedUris] = useState<string[]>([]);

  const { status, data, reload } = useAsyncResource(
    async (): Promise<{ mow: Mow | null; zones: Zone[]; opener: boolean }> => {
      const mow = await mowRepository.getMowById(mowId);
      if (!mow) return { mow: null, zones: [], opener: false };
      const property = await propertyRepository.getById(mow.propertyId);
      // Only a pre-emergent can open the season; that needs the whole log.
      const opener = isPreEmergent(mow)
        ? isSeasonOpener(mow, await mowRepository.listMows(), Date.now())
        : false;
      return { mow, zones: property?.zones ?? [], opener };
    },
  );
  const mow = data?.mow ?? null;
  const model =
    mow && data ? buildMowDetailModel(mow, data.zones, { seasonOpener: data.opener }) : null;
  const title = model?.title;
  const noun = model?.noun;

  const openEdit = useCallback(
    () => navigation.navigate('MowEdit', { mowId }),
    [navigation, mowId],
  );

  // Header/Title: the session's date, with `Edit` on the right once it loads.
  useEffect(() => {
    if (title === undefined || noun === undefined) return;
    navigation.setOptions({
      title,
      headerRight: () => (
        <Pressable
          onPress={openEdit}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`Edit this ${noun}`}
        >
          <Text style={styles.headerAction}>Edit</Text>
        </Pressable>
      ),
    });
  }, [navigation, title, noun, openEdit]);

  // The share card reads only this session and the lawn, both already loaded.
  const onShare = useCallback(() => {
    if (!mow || !data) return;
    setShareModel(buildShareCardModel(mow, data.zones, { seasonOpener: data.opener }));
  }, [mow, data]);

  const markFailed = useCallback(
    (uri: string) => setFailedUris((prev) => (prev.includes(uri) ? prev : [...prev, uri])),
    [],
  );

  // A rejected read surfaces the error state instead of hanging on blank.
  if (status === 'error') return <ErrorState onRetry={reload} />;
  // First read in flight: the bare ground.
  if (data === null) return <View style={styles.screen} />;

  if (mow === null || model === null) {
    return (
      <View style={[styles.screen, styles.gone]}>
        <Text style={styles.goneText}>This mow is no longer in your log.</Text>
        <Button label="Back" variant="text" onPress={() => navigation.goBack()} />
      </View>
    );
  }

  const usable = (uri: string | null) => (uri !== null && !failedUris.includes(uri) ? uri : null);
  const before = usable(model.beforePhotoUri);
  const after = usable(model.afterPhotoUri);
  const hasPhoto = before !== null || after !== null;

  const detailRows: { key: string; node: (first: boolean) => ReactNode }[] = [];
  for (const row of model.jobRows) {
    detailRows.push({
      key: row.label,
      node: (first) => (
        <DetailRow key={row.label} label={row.label} first={first}>
          <Text style={styles.detailText}>{row.value}</Text>
        </DetailRow>
      ),
    });
  }
  if (model.weather !== null) {
    const weather = model.weather;
    detailRows.push({
      key: 'weather',
      node: (first) => (
        <DetailRow key="weather" label="Weather" first={first}>
          <Text style={styles.detailText} testID="mow-weather">
            {weather}
          </Text>
        </DetailRow>
      ),
    });
  }
  if (model.zones !== null) {
    const zones = model.zones;
    detailRows.push({
      key: 'zones',
      node: (first) => (
        <DetailRow key="zones" label="Zones" first={first}>
          <Text style={styles.detailText} testID="mow-zones">
            {zones}
          </Text>
        </DetailRow>
      ),
    });
  }
  if (model.tools.length > 0) {
    detailRows.push({
      key: 'tools',
      node: (first) => (
        <DetailRow key="tools" label={model.toolsLabel} first={first}>
          <View style={styles.pills} testID="mow-tools">
            {model.tools.map((label) => (
              <Pill key={label} label={label} />
            ))}
          </View>
        </DetailRow>
      ),
    });
  }
  if (model.done.length > 0) {
    detailRows.push({
      key: 'done',
      node: (first) => (
        <DetailRow key="done" label="Done" first={first}>
          <View style={styles.pills} testID="mow-done">
            {model.done.map((label) => (
              <Pill key={label} label={label} />
            ))}
          </View>
        </DetailRow>
      ),
    });
  }

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
      >
        {hasPhoto ? (
          <PhotoHero before={before} after={after} onError={markFailed} />
        ) : (
          model.artZones.length > 0 && (
            <Card style={styles.artCard}>
              <LawnArt
                zones={model.artZones}
                height={ART_HEIGHT}
                accessibilityLabel={`Your lawn: ${model.artCaption}`}
              />
              <View style={styles.artCaptionRow}>
                <Text style={styles.artCaption}>{model.artCaption}</Text>
                <Pressable
                  onPress={openEdit}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Add a photo"
                >
                  <Text style={styles.artLink}>Add a photo</Text>
                </Pressable>
              </View>
            </Card>
          )
        )}

        <Card>
          <Eyebrow>{model.eyebrow}</Eyebrow>
          <Text style={styles.duration} numberOfLines={1} adjustsFontSizeToFit>
            {model.duration}
          </Text>
          <Text style={styles.started}>{model.startedLine}</Text>
          {model.lawnCells.length > 0 && (
            <View style={[styles.statRow, styles.rule]} testID="mow-detail-lawn-stats">
              <StatRow cells={model.lawnCells} />
            </View>
          )}
          {model.effortCells.length > 0 && (
            <View style={[styles.statRow, styles.rule]} testID="mow-detail-effort-stats">
              <StatRow cells={model.effortCells} />
            </View>
          )}
          {model.fromHealth && <Text style={styles.source}>Activity from Apple Health</Text>}
        </Card>

        {model.hasDetails && (
          <Card style={styles.details}>
            {detailRows.map((row, i) => row.node(i === 0))}
            {model.notes !== null && (
              <View style={[styles.notesRow, detailRows.length > 0 && styles.rule]}>
                <Text style={styles.detailLabel}>Notes</Text>
                <Text style={styles.notes} testID="mow-notes">
                  {model.notes}
                </Text>
              </View>
            )}
          </Card>
        )}

        <Button
          label={model.shareLabel}
          variant="primary"
          fullWidth
          onPress={() => void onShare()}
        />
      </ScrollView>
      {shareModel && <ShareCardModal model={shareModel} onClose={() => setShareModel(null)} />}
    </>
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
  headerAction: { fontSize: typography.body, color: colors.primary, fontWeight: '600' },

  photoHero: {
    height: PHOTO_HEIGHT,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  photo: { width: '100%', height: '100%' },
  toggle: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    padding: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.photoControl,
  },
  toggleOption: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  toggleOptionSelected: { backgroundColor: colors.surface },
  toggleLabel: {
    fontSize: typography.caption,
    fontWeight: '600',
    color: colors.textOnColor,
  },
  toggleLabelSelected: { color: colors.ink },
  photoTag: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  photoTagLabel: { fontSize: typography.footnote, fontWeight: '600', color: colors.ink },

  artCard: { gap: spacing.md },
  artCaptionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: spacing.sm,
    rowGap: spacing.xs,
  },
  artCaption: { fontSize: typography.caption, color: colors.textSecondary },
  artLink: { fontSize: typography.caption, fontWeight: '600', color: colors.primary },

  duration: {
    fontSize: typography.detailValue,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    marginTop: spacing.xs,
  },
  started: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
    marginTop: 2,
  },
  source: {
    fontSize: typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  statRow: { marginTop: spacing.lg, paddingTop: spacing.lg },
  rule: {
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },

  // Rows supply the card's vertical padding, so the first and last sit 20 in.
  details: { paddingVertical: 20 - ROW_PADDING },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.lg,
    paddingVertical: ROW_PADDING,
  },
  detailLabel: { fontSize: typography.bodySmall, color: colors.textSecondary },
  detailValue: { flexShrink: 1, alignItems: 'flex-end' },
  detailText: {
    fontSize: typography.bodySmall,
    fontWeight: '500',
    color: colors.ink,
    textAlign: 'right',
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
  },
  notesRow: { paddingVertical: ROW_PADDING, gap: spacing.xs },
  notes: { fontSize: typography.bodySmall, lineHeight: 21, color: colors.ink },
});
