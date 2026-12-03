import { StyleSheet, View } from 'react-native';
import Chip from '../components/Chip';
import { EQUIPMENT_TYPES, equipmentTypeShortLabel } from '../equipment/catalog';
import type { EquipmentType } from '../equipment/models';
import { spacing } from '../theme';

type Props = {
  /** Currently-selected job types. */
  selected: EquipmentType[];
  onToggle: (type: EquipmentType) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

/**
 * The four fixed job-type chips (Mow, Trim, Edge, Blow) as a multi-select.
 * Plain enum values, no garage dependency.
 */
export default function ToolTypePicker({
  selected,
  onToggle,
  disabled = false,
  accessibilityLabel,
}: Props) {
  const chosen = new Set(selected);
  return (
    <View style={styles.row} accessibilityLabel={accessibilityLabel}>
      {EQUIPMENT_TYPES.map(({ value }) => (
        <Chip
          key={value}
          label={equipmentTypeShortLabel(value)}
          selected={chosen.has(value)}
          onPress={() => onToggle(value)}
          disabled={disabled}
          role="checkbox"
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
