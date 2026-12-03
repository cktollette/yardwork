import { StyleSheet, View } from 'react-native';
import Chip from '../components/Chip';
import { spacing } from '../theme';
import { LEAF_METHODS, SESSION_JOBS, type LeafMethod, type SessionJob } from './job';

type JobProps = {
  /** The chosen job. Exactly one is always chosen. */
  selected: SessionJob;
  onChange: (job: SessionJob) => void;
  disabled?: boolean;
};

/**
 * What the session was: `Mow` or `Leaf cleanup`, as a single-select chip row.
 * One is always chosen, so pressing the chosen chip does nothing.
 */
export function JobPicker({ selected, onChange, disabled = false }: JobProps) {
  return (
    <View style={styles.row} accessibilityLabel="Job">
      {SESSION_JOBS.map(({ value, label }) => (
        <Chip
          key={value}
          label={label}
          selected={value === selected}
          // "Mow" is also a tool chip on the same screen: name the group.
          accessibilityLabel={`Job: ${label}`}
          onPress={() => {
            if (value !== selected) onChange(value);
          }}
          disabled={disabled}
        />
      ))}
    </View>
  );
}

type MethodProps = {
  /** Currently-selected leaf methods. */
  selected: LeafMethod[];
  onToggle: (method: LeafMethod) => void;
  disabled?: boolean;
};

/**
 * How the leaves were handled (Sweeper, Blower, Mulching mower) as a
 * multi-select: a cleanup often uses more than one. Optional, like tools.
 */
export function LeafMethodPicker({ selected, onToggle, disabled = false }: MethodProps) {
  const chosen = new Set(selected);
  return (
    <View style={styles.row} accessibilityLabel="Leaf cleanup method">
      {LEAF_METHODS.map(({ value, label }) => (
        <Chip
          key={value}
          label={label}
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
