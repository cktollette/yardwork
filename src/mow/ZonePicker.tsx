import { StyleSheet, View } from 'react-native';
import Chip from '../components/Chip';
import { spacing } from '../theme';

/** The minimal zone shape the picker needs. */
export type PickerZone = { id: string; name: string };

type Props = {
  /** The property's zones (render one chip each). */
  zones: PickerZone[];
  /** Currently-selected zone ids. */
  selectedIds: string[];
  onToggle: (zoneId: string) => void;
  disabled?: boolean;
};

/**
 * Multi-select zone chips for "which zones did this mow cover". All zones
 * selected = the whole lawn (the save/edit flow collapses that to an absent
 * zoneIds; see models.ts).
 *
 * Minimum-one invariant: the last remaining selected chip is disabled, so a mow
 * can never cover zero zones. Prevention at the source: no empty state, no
 * save-time error (D-031: no friction at save). Single-zone lawns don't render
 * this at all; that suppression lives in the screens.
 */
export default function ZonePicker({ zones, selectedIds, onToggle, disabled = false }: Props) {
  const chosen = new Set(selectedIds);
  return (
    <View style={styles.row} accessibilityLabel="Zones covered">
      {zones.map((zone) => {
        const isSelected = chosen.has(zone.id);
        // Can't deselect the only selected zone: keeps at least one.
        const locked = isSelected && selectedIds.length === 1;
        return (
          <Chip
            key={zone.id}
            label={zone.name}
            selected={isSelected}
            onPress={() => onToggle(zone.id)}
            disabled={disabled || locked}
            role="checkbox"
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
