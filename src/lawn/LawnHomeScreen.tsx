import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Button from '../components/Button';
import Card, { CARD_PADDING } from '../components/Card';
import ChipRow from '../components/ChipRow';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import LargeHeader from '../components/LargeHeader';
import ListRow from '../components/ListRow';
import Pill from '../components/Pill';
import { useAsyncResource } from '../components/useAsyncResource';
import { equipmentRepository } from '../equipment/asyncStorageRepositories';
import { mowRepository, propertyRepository } from '../mow/asyncStorageRepositories';
import { photoStore } from '../photos';
import { albumPhotos } from '../album/albumPhotos';
import LawnAlbumCard from '../album/LawnAlbumCard';
import PatternCard from '../pattern/PatternCard';
import { defaultPlan } from '../pattern/pattern';
import { readPatternPlan } from '../pattern/planStore';
import { formatThousands } from '../mow/format';
import type { Zone } from '../mow/models';
import type { RootTabScreenProps } from '../mow/navigation';
import { useTabBarClearance } from '../navigation/tabBarMetrics';
import { garageSubtitle } from '../profile/sections';
import { colors, radii, spacing, typography } from '../theme';
import { GRASS_TYPES } from './grassTypes';
import LawnArt from './LawnArt';
import { hasDrawableZone } from './lawnArtGeometry';
import { hasLawn } from './prompts';
import { totalAreaSqFt } from './zones';

type Props = RootTabScreenProps<'Lawn'>;

/** Height of the hero panel that holds the art (or the empty outlines). */
const PANEL_HEIGHT = 150;

/** Retrace and Delete: generous, but short on top so it stays clear of the name line's. */
const ACTION_HIT_SLOP = { top: 6, bottom: 12, left: 12, right: 12 };

function formatArea(sqft: number): string {
  return `${formatThousands(sqft)} sq ft`;
}

/**
 * One zone: its name and area, its grass type as a pill, and Retrace and
 * Delete. Tapping the name line or the pill opens the inline editor (name
 * field and grass type chips) inside the same card.
 */
function ZoneCard({
  zone,
  onRename,
  onSetGrassType,
  onRetrace,
  onDelete,
}: {
  zone: Zone;
  /** Resolves true once the name is saved, false when the write failed. */
  onRename: (zoneId: string, name: string) => Promise<boolean>;
  onSetGrassType: (zoneId: string, grassType: string | undefined) => void;
  onRetrace: (zoneId: string) => void;
  onDelete: (zoneId: string, name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(zone.name);

  // A rename still being written. A second commit (Done on the keyboard, then
  // a tap on the name line) joins it and never sends the same write twice.
  const pendingRename = useRef<Promise<boolean> | null>(null);

  /** Saves a changed name. True when there is nothing left unsaved. */
  const commitName = (): Promise<boolean> => {
    if (pendingRename.current) return pendingRename.current;
    const trimmed = name.trim();
    if (!trimmed || trimmed === zone.name) {
      setName(zone.name); // ignore blanks; snap back
      return Promise.resolve(true);
    }
    const write = onRename(zone.id, trimmed).finally(() => {
      pendingRename.current = null;
    });
    pendingRename.current = write;
    return write;
  };
  const toggle = async () => {
    if (!editing) {
      setEditing(true);
      return;
    }
    // Closing the editor keeps a name that was typed but not submitted. If
    // that write fails the editor stays open with what was typed.
    if (await commitName()) setEditing(false);
  };

  return (
    <Card style={styles.zoneCard}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={`${zone.name}, ${formatArea(zone.areaSqFt)}`}
        accessibilityHint="Edit the name and grass type"
        accessibilityState={{ expanded: editing }}
        testID={`zone-${zone.id}`}
        // The card's own padding is part of the target: tap anywhere up top.
        hitSlop={{ top: CARD_PADDING, left: CARD_PADDING, right: CARD_PADDING, bottom: 6 }}
        style={({ pressed }) => [styles.zoneTop, pressed && styles.pressed]}
      >
        <Text style={styles.zoneName} numberOfLines={1}>
          {zone.name}
        </Text>
        <Text style={styles.zoneArea} testID={`zone-area-${zone.id}`}>
          {formatArea(zone.areaSqFt)}
        </Text>
      </Pressable>

      <View style={styles.zoneBottom}>
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={
            zone.grassType
              ? `Grass type ${zone.grassType}, change for ${zone.name}`
              : `Add grass type for ${zone.name}`
          }
          hitSlop={8}
          style={({ pressed }) => [styles.grassSlot, pressed && styles.pressed]}
        >
          {zone.grassType ? (
            <Pill label={zone.grassType} />
          ) : (
            <Text style={styles.addGrass}>Add grass type</Text>
          )}
        </Pressable>
        <View style={styles.zoneActions}>
          <Pressable
            onPress={() => onRetrace(zone.id)}
            accessibilityRole="button"
            accessibilityLabel={`Retrace ${zone.name}`}
            testID={`retrace-${zone.id}`}
            hitSlop={ACTION_HIT_SLOP}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.retraceText}>Retrace</Text>
          </Pressable>
          <Pressable
            onPress={() => onDelete(zone.id, zone.name)}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${zone.name}`}
            testID={`delete-${zone.id}`}
            hitSlop={ACTION_HIT_SLOP}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.deleteText}>Delete</Text>
          </Pressable>
        </View>
      </View>

      {editing && (
        <View style={styles.editor} testID={`zone-editor-${zone.id}`}>
          <View style={styles.editorField}>
            <Eyebrow>NAME</Eyebrow>
            <TextInput
              style={styles.nameInput}
              value={name}
              onChangeText={setName}
              onEndEditing={() => void commitName()}
              returnKeyType="done"
              accessibilityLabel={`Zone name for ${zone.name}`}
            />
          </View>
          <View style={styles.editorField}>
            <Eyebrow>GRASS TYPE (OPTIONAL)</Eyebrow>
            <ChipRow
              options={GRASS_TYPES}
              selected={zone.grassType}
              onChange={(value) => onSetGrassType(zone.id, value)}
              clearable
              accessibilityLabel={(g) => `Grass type ${g} for ${zone.name}`}
            />
          </View>
        </View>
      )}
    </Card>
  );
}

/** The empty hero: two dashed outlines where the user's zones will be. */
function EmptyLawnOutlines() {
  return (
    <Svg
      width="100%"
      height={PANEL_HEIGHT}
      viewBox={`0 0 320 ${PANEL_HEIGHT}`}
      testID="lawn-empty-outlines"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {['M26 38L150 24L162 96L78 118L22 88Z', 'M196 44L292 30L298 112L204 126Z'].map((d) => (
        <Path
          key={d}
          d={d}
          fill="none"
          stroke={colors.placeholderStroke}
          strokeWidth={2}
          strokeDasharray="6 5"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}

/**
 * Lawn tab root. A lawn is a set of named zones: this screen draws them
 * (LawnArt), totals their area, and lists them with rename / grass type /
 * retrace / delete. "Retrace" opens the shared LawnDraw editor for that zone.
 * All property access goes through the repository interface (D-013).
 */
export default function LawnHomeScreen({ navigation }: Props) {
  // The floating tab bar takes no layout space; the last row must clear it.
  const tabBarClearance = useTabBarClearance();
  // Reloads on focus so the list reflects a zone just drawn/edited/removed.
  // The zone mutations below persist and then reload() — data-wins keeps the
  // current lawn on screen during the re-read, so there is no flash.
  const { status, data, reload } = useAsyncResource(() =>
    Promise.all([
      propertyRepository.getOrCreateDefault(),
      equipmentRepository.list(),
      mowRepository.listMows(),
      readPatternPlan(),
    ]).then(([prop, equipment, sessions, plan]) => ({
      property: prop,
      equipmentCount: equipment.length,
      // The Lawn Album card (D-135): every session's photos, newest first.
      album: albumPhotos(sessions, (uri) => photoStore.exists(uri)),
      // The Pattern card (D-139). No mow carries a pattern until the hookup (PR 2), so
      // there is no last heading yet and the default is stripes N-S.
      plan: plan ?? defaultPlan(null),
    })),
  );
  const property = data?.property ?? null;

  // Failed writes say so and leave the card as it was (never silent).
  const onRename = useCallback(
    async (zoneId: string, name: string): Promise<boolean> => {
      if (!property) return false;
      try {
        await propertyRepository.updateZone(property.id, zoneId, { name });
      } catch {
        Alert.alert("Couldn't rename zone", 'Please try again.');
        return false;
      }
      reload();
      return true;
    },
    [property, reload],
  );

  const onSetGrassType = useCallback(
    async (zoneId: string, grassType: string | undefined) => {
      if (!property) return;
      try {
        // Present-but-undefined key clears; a value sets it.
        await propertyRepository.updateZone(property.id, zoneId, { grassType });
      } catch {
        Alert.alert("Couldn't save grass type", 'Please try again.');
      }
      reload();
    },
    [property, reload],
  );

  const onRetrace = useCallback(
    (zoneId: string) => {
      if (!property) return;
      navigation.navigate('LawnDraw', { propertyId: property.id, mode: 'edit', zoneId });
    },
    [property, navigation],
  );

  const onAdd = useCallback(() => {
    if (!property) return;
    navigation.navigate('LawnDraw', { propertyId: property.id, mode: 'create' });
  }, [property, navigation]);

  const onDelete = useCallback(
    (zoneId: string, name: string) => {
      if (!property) return;
      Alert.alert('Delete this zone?', `"${name}" will be removed from your lawn.`, [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await propertyRepository.deleteZone(property.id, zoneId);
            } catch {
              Alert.alert("Couldn't delete zone", 'Please try again.');
            }
            reload();
          },
        },
      ]);
    },
    [property, reload],
  );

  // A rejected read surfaces the error state instead of hanging on blank.
  if (status === 'error') {
    return (
      <View style={styles.container}>
        <LargeHeader title="Lawn" />
        <ErrorState onRetry={reload} />
      </View>
    );
  }
  // First read in flight: the header on bare ground, not a flash of the empty state.
  if (data === null || property === null) {
    return (
      <View style={styles.container}>
        <LargeHeader title="Lawn" />
      </View>
    );
  }

  const drawn = hasLawn(property.zones);
  const zoneCount = property.zones.length;

  return (
    <View style={styles.container}>
      <LargeHeader title="Lawn" />
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingBottom: tabBarClearance }]}
        keyboardShouldPersistTaps="handled"
        // Keeps a zone's name field above the keyboard (it sits low on the screen).
        automaticallyAdjustKeyboardInsets
      >
        {drawn ? (
          <>
            <Card style={styles.hero}>
              {/* Zones whose vertices cannot be drawn get no art, never a blank panel. */}
              {hasDrawableZone(property.zones) && (
                <View style={styles.panel}>
                  <LawnArt
                    zones={property.zones}
                    height={PANEL_HEIGHT}
                    showNames
                    accessibilityLabel={`Your lawn: ${property.zones.map((z) => z.name).join(', ')}`}
                  />
                </View>
              )}
              <View style={styles.total}>
                <Eyebrow>TOTAL LAWN AREA</Eyebrow>
                <Text
                  style={styles.totalValue}
                  testID="lawn-total"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatArea(totalAreaSqFt(property.zones))}
                </Text>
                <Text style={styles.zoneCount}>
                  {`${zoneCount} ${zoneCount === 1 ? 'zone' : 'zones'}`}
                </Text>
              </View>
            </Card>

            <LawnAlbumCard photos={data.album} onOpen={() => navigation.navigate('LawnAlbum')} />

            {hasDrawableZone(property.zones) && (
              <PatternCard
                zones={property.zones}
                plan={data.plan}
                lastHeading={null}
                onOpen={() => navigation.navigate('PatternPlanner')}
              />
            )}

            {property.zones.map((zone) => (
              <ZoneCard
                key={zone.id}
                zone={zone}
                onRename={onRename}
                onSetGrassType={onSetGrassType}
                onRetrace={onRetrace}
                onDelete={onDelete}
              />
            ))}

            <Button label="Add zone" variant="secondary" fullWidth onPress={onAdd} />
          </>
        ) : (
          <Card style={styles.hero}>
            <View style={styles.panel}>
              <EmptyLawnOutlines />
            </View>
            <View style={styles.emptyText}>
              <Text style={styles.emptyTitle} accessibilityRole="header">
                Draw your lawn
              </Text>
              <Text style={styles.explainer}>
                Trace your lawn once to unlock area and efficiency stats. Add more zones
                (front, back, side) any time.
              </Text>
            </View>
            <Button label="Draw your lawn" variant="primary" fullWidth onPress={onAdd} />
          </Card>
        )}
        {/* The album needs no drawn lawn: under the Draw your lawn card when empty. */}
        {!drawn && (
          <LawnAlbumCard photos={data.album} onOpen={() => navigation.navigate('LawnAlbum')} />
        )}

        <Card style={styles.listCard}>
          <ListRow
            title="Equipment garage"
            subtitle={garageSubtitle(data.equipmentCount)}
            onPress={() => navigation.navigate('Garage')}
          />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  hero: { gap: spacing.lg },
  panel: {
    height: PANEL_HEIGHT,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  total: { gap: 2 },
  totalValue: {
    fontSize: typography.lawnTotal,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  zoneCount: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
  },
  zoneCard: { gap: spacing.md },
  zoneTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  zoneName: {
    flex: 1,
    fontSize: typography.zoneName,
    fontWeight: '600',
    color: colors.ink,
  },
  zoneArea: {
    fontSize: typography.bodySmall,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  zoneBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  grassSlot: { flexShrink: 1 },
  addGrass: {
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
  },
  zoneActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  retraceText: { color: colors.primary, fontSize: typography.bodySmall, fontWeight: '600' },
  deleteText: { color: colors.textSecondary, fontSize: typography.bodySmall },
  editor: {
    gap: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineOnSurface,
  },
  editorField: { gap: spacing.sm },
  nameInput: {
    minHeight: 48,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
    fontSize: typography.body,
    color: colors.ink,
  },
  emptyText: { gap: spacing.xs },
  emptyTitle: {
    fontSize: typography.titleLarge,
    fontWeight: '700',
    color: colors.ink,
  },
  explainer: {
    fontSize: typography.bodySmall,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  // The row brings its own vertical padding; the card keeps the side padding.
  listCard: { paddingVertical: spacing.xs, paddingHorizontal: CARD_PADDING },
  pressed: { opacity: 0.7 },
});
