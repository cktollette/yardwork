import { Pressable, StyleSheet, Text, View } from 'react-native';
import DisplayText from '../components/DisplayText';
import { colors, spacing, typography } from '../theme';
import { HomeCard, HomeCardLabel } from './HomeCard';
import type { PreEmergentCardModel } from './preEmergentCard';

const TRACK_HEIGHT = 8;

type Props = {
  model: PreEmergentCardModel;
  onOpenMow: () => void;
  onRemind: () => void;
};

/**
 * The Pre-emergent card (bold-home.md): days to the window (or `Open now` /
 * `Closed`), the zone and the date, a track from Dec 1 to the close date, and
 * the reminder line. The track is decorative: its dates are in the text.
 */
export default function PreEmergentCard({ model, onOpenMow, onRemind }: Props) {
  const lead = model.days ? `${model.days.value} ${model.days.unit}` : (model.word ?? '');
  const label = a11y(model, lead);
  // The facts read as one element; Remind me stays its own button beside them.
  const info = (
    <View accessible accessibilityLabel={label}>
      <HomeCardLabel>Pre-emergent window</HomeCardLabel>
      <View style={styles.top}>
        {model.days ? (
          <View style={styles.countRow}>
            <DisplayText size={typography.cardDisplay}>{model.days.value}</DisplayText>
            <Text style={styles.unit}>{model.days.unit}</Text>
          </View>
        ) : (
          <DisplayText size={typography.cardWord}>{model.word ?? ''}</DisplayText>
        )}
        <View style={styles.right}>
          <Text style={styles.zone}>{`Zone ${model.zone}`}</Text>
          <Text style={styles.date}>{model.dateLine}</Text>
        </View>
      </View>
      <Track today={model.track.today} opens={model.track.opens} />
      <View style={styles.trackLabels}>
        <Text style={styles.trackLabel}>{model.trackStart}</Text>
        <Text style={styles.trackLabel}>{model.trackEnd}</Text>
      </View>
      {model.reminder === 'set' && <Text style={styles.reminderSet}>Reminder set</Text>}
    </View>
  );
  if (!model.opensMow) {
    return (
      <HomeCard testID="pre-emergent-card">
        {info}
        {model.reminder === 'ask' && (
          <Pressable
            onPress={onRemind}
            accessibilityRole="button"
            accessibilityLabel="Remind me"
            accessibilityHint="Asks to send one notification when the window opens"
            hitSlop={8}
            style={({ pressed }) => [styles.remind, pressed && styles.pressed]}
          >
            <Text style={styles.remindText}>Remind me</Text>
          </Pressable>
        )}
      </HomeCard>
    );
  }
  return (
    <Pressable
      onPress={onOpenMow}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the Mow tab"
      style={({ pressed }) => pressed && styles.pressed}
    >
      <HomeCard testID="pre-emergent-card">{info}</HomeCard>
    </Pressable>
  );
}

function a11y(model: PreEmergentCardModel, lead: string): string {
  const reminder = model.reminder === 'set' ? '. Reminder set' : '';
  return `Pre-emergent window. ${lead}. Zone ${model.zone}, ${model.dateLine}. Window ${model.trackEnd}${reminder}`;
}

/** `ink` up to today, `track` until the window, `primary` for the window. */
function Track({ today, opens }: { today: number; opens: number }) {
  const inkTo = Math.min(today, opens);
  return (
    <View
      style={styles.track}
      testID="pre-emergent-track"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.segment, { width: `${inkTo * 100}%`, backgroundColor: colors.ink }]} />
      <View
        style={[
          styles.segment,
          { width: `${(opens - inkTo) * 100}%`, backgroundColor: colors.track },
        ]}
      />
      <View style={[styles.segment, { flex: 1, backgroundColor: colors.primary }]} />
      {today > opens && today < 1 && (
        <View
          testID="pre-emergent-today"
          style={[styles.today, { left: `${today * 100}%` }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.xs,
  },
  countRow: { flexDirection: 'row', alignItems: 'baseline' },
  unit: {
    marginLeft: spacing.xs,
    fontSize: typography.cardDisplayUnit,
    fontWeight: '600',
    color: colors.ink,
  },
  right: { alignItems: 'flex-end', paddingBottom: spacing.sm },
  zone: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.ink },
  date: { marginTop: 2, fontSize: typography.caption, color: colors.textSecondary },
  track: {
    flexDirection: 'row',
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    overflow: 'hidden',
    marginTop: spacing.md,
    backgroundColor: colors.track,
  },
  segment: { height: TRACK_HEIGHT },
  today: {
    position: 'absolute',
    top: 0,
    width: 2,
    height: TRACK_HEIGHT,
    marginLeft: -1,
    backgroundColor: colors.ink,
  },
  trackLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  trackLabel: { fontSize: typography.caption, color: colors.textSecondary },
  remind: { alignSelf: 'flex-start', marginTop: spacing.md },
  remindText: { fontSize: typography.bodySmall, fontWeight: '600', color: colors.primary },
  reminderSet: { marginTop: spacing.md, fontSize: typography.bodySmall, color: colors.textSecondary },
  pressed: { opacity: 0.7 },
});
