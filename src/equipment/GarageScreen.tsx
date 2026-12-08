import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Button from '../components/Button';
import ErrorState from '../components/ErrorState';
import Eyebrow from '../components/Eyebrow';
import { useAsyncResource } from '../components/useAsyncResource';
import type { RootStackScreenProps } from '../mow/navigation';
import { colors, spacing, typography } from '../theme';
import { equipmentRepository } from './asyncStorageRepositories';
import { EQUIPMENT_TYPES } from './catalog';
import EquipmentCard from './EquipmentCard';

type Props = RootStackScreenProps<'Garage'>;

/** Between a group's last card and the next group's eyebrow. */
const GROUP_GAP = 10;

/**
 * The equipment garage (docs/design/redesign.md, Garage): one group per type
 * that has a piece, in the fixed order Mower, Trimmer, Edger, Blower, each an
 * eyebrow over one card per piece, then `Add equipment` at the bottom (where
 * Lawn puts `Add zone`). Tapping a card opens it in the form. All access goes
 * through the repository interface (D-013), never AsyncStorage directly.
 */
export default function GarageScreen({ navigation }: Props) {
  // Reloads on focus so a just-added/edited/deleted item is reflected.
  const { status, data: equipment, reload } = useAsyncResource(() =>
    equipmentRepository.list(),
  );

  // A rejected read surfaces the error state instead of hanging on blank.
  if (status === 'error') return <ErrorState onRetry={reload} />;
  // First read in flight: the bare ground, no flash of the empty state.
  if (equipment === null) return <View style={styles.container} />;

  const add = (
    <Button
      label="Add equipment"
      variant="primary"
      fullWidth
      onPress={() => navigation.navigate('EquipmentForm')}
    />
  );

  if (equipment.length === 0) {
    return (
      <View style={[styles.container, styles.emptyScreen]}>
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No equipment yet</Text>
          <Text style={styles.emptyHint}>
            Add your mower, trimmer, and other tools to build your garage.
          </Text>
        </View>
        <View style={styles.emptyAction}>{add}</View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Fixed type order; a group only for a type that has a piece. */}
      {EQUIPMENT_TYPES.map(({ value: type, label }) => {
        const items = equipment.filter((e) => e.type === type);
        if (items.length === 0) return null;
        return (
          <View key={type} style={styles.group} testID={`garage-group-${type}`}>
            <Eyebrow>{label.toUpperCase()}</Eyebrow>
            {items.map((item) => (
              <EquipmentCard
                key={item.id}
                equipment={item}
                onPress={() => navigation.navigate('EquipmentForm', { equipmentId: item.id })}
              />
            ))}
          </View>
        );
      })}
      <View style={styles.addAction}>{add}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: GROUP_GAP,
  },
  group: { gap: spacing.sm },
  // 16 between the last card and the button.
  addAction: { marginTop: spacing.lg - GROUP_GAP },
  emptyScreen: { justifyContent: 'center', padding: spacing.lg },
  empty: { alignItems: 'center', gap: spacing.sm },
  emptyTitle: {
    fontSize: typography.title,
    fontWeight: '600',
    color: colors.ink,
  },
  emptyHint: {
    maxWidth: 280,
    fontSize: typography.bodySmall,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyAction: { marginTop: spacing.xl, alignSelf: 'stretch' },
});
