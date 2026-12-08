import { Pressable, StyleSheet, Text, View } from 'react-native';
import Card from '../components/Card';
import Chevron from '../components/Chevron';
import Pill from '../components/Pill';
import { colors, spacing, typography } from '../theme';
import { driveTypeLabel, powerSourceLabel } from './catalog';
import { displayName } from './equipment';
import type { Equipment } from './models';

type Props = {
  equipment: Equipment;
  onPress?: () => void;
};

/**
 * One piece of equipment in the Garage (docs/design/redesign.md, Garage): the
 * name (nickname, else `Brand Model`), `Brand Model` under it only when a
 * nickname is set, then outline Pills (power source always, drive type when
 * set). The type is not repeated: the group's eyebrow says it. Pressable cards
 * carry a drawn chevron and open the form.
 */
export default function EquipmentCard({ equipment, onPress }: Props) {
  const name = displayName(equipment);
  const hasNickname = Boolean(equipment.nickname?.trim());
  const brandModel = displayName({ brand: equipment.brand, model: equipment.model });
  const pills = [powerSourceLabel(equipment.powerSource)];
  if (equipment.driveType != null) pills.push(driveTypeLabel(equipment.driveType));

  const body = (
    <Card style={styles.card}>
      <View style={styles.main}>
        <Text style={styles.name}>{name}</Text>
        {hasNickname && brandModel.length > 0 ? (
          <Text style={styles.brandModel}>{brandModel}</Text>
        ) : null}
        <View style={styles.pills}>
          {pills.map((label) => (
            <Pill key={label} label={label} />
          ))}
        </View>
      </View>
      {onPress ? <Chevron color={colors.textMuted} /> : null}
    </Card>
  );

  if (!onPress) return body;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, hasNickname ? brandModel : null, ...pills]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Opens the equipment form"
      style={({ pressed }) => (pressed ? styles.pressed : undefined)}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  main: { flex: 1 },
  name: {
    fontSize: typography.equipmentName,
    fontWeight: '600',
    color: colors.ink,
  },
  brandModel: {
    fontSize: typography.equipmentDetail,
    color: colors.textSecondary,
    marginTop: 2,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.sm,
  },
  pressed: { opacity: 0.7 },
});
