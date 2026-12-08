import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Button from '../components/Button';
import Card from '../components/Card';
import ChipRow from '../components/ChipRow';
import ErrorState from '../components/ErrorState';
import SegmentedControl from '../components/SegmentedControl';
import type { RootStackScreenProps } from '../mow/navigation';
import { colors, radii, spacing, typography } from '../theme';
import { equipmentRepository } from './asyncStorageRepositories';
import {
  brandsForType,
  DRIVE_TYPES,
  EQUIPMENT_TYPES,
  POWER_SOURCES,
} from './catalog';
import type { DriveType, EquipmentType, PowerSource } from './models';

type Props = RootStackScreenProps<'EquipmentForm'>;

/**
 * Add or edit a piece of equipment (docs/design/redesign.md, Equipment form).
 * One card: type, brand (freeform with one-tap type-aware chips), model,
 * nickname, power source, and, for mowers only, drive type (optional: tapping
 * the chosen segment clears it). `Save equipment` under the card; edit mode
 * adds `Delete equipment` (hard delete, D-027). All persistence goes through
 * the repository.
 */
export default function EquipmentFormScreen({ navigation, route }: Props) {
  const editId = route.params?.equipmentId;
  const isEdit = editId != null;

  const [loading, setLoading] = useState(isEdit);
  const [notFound, setNotFound] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [type, setType] = useState<EquipmentType>('mower');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [nickname, setNickname] = useState('');
  const [powerSource, setPowerSource] = useState<PowerSource | undefined>(undefined);
  const [driveType, setDriveType] = useState<DriveType | undefined>(undefined);
  const [busyAction, setBusyAction] = useState<'save' | 'delete' | null>(null);
  const busy = busyAction !== null;

  useEffect(() => {
    navigation.setOptions({ title: isEdit ? 'Edit equipment' : 'Add equipment' });
  }, [navigation, isEdit]);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    equipmentRepository.getById(editId).then(
      (loaded) => {
        if (!active) return;
        if (!loaded) {
          setNotFound(true);
        } else {
          setType(loaded.type);
          setBrand(loaded.brand);
          setModel(loaded.model ?? '');
          setNickname(loaded.nickname ?? '');
          setPowerSource(loaded.powerSource);
          setDriveType(loaded.driveType);
        }
        setLoading(false);
      },
      (e: unknown) => {
        if (!active) return;
        if (__DEV__) console.warn(`[equipment-form] read failed: ${String(e)}`);
        setLoadFailed(true);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [isEdit, editId, loadAttempt]);

  // Changing away from a mower drops any chosen drive type (mower-only).
  const handleTypeChange = useCallback((next: EquipmentType | undefined) => {
    if (next === undefined) return; // Type cannot be cleared.
    setType(next);
    if (next !== 'mower') setDriveType(undefined);
  }, []);

  const handleSave = useCallback(async () => {
    if (busy) return;

    const trimmedBrand = brand.trim();
    const trimmedModel = model.trim();
    // Model is optional (testers often don't have a model number handy); only
    // brand and power source block a save. A blank model is dropped by
    // normalization, so passing it through is safe.
    if (!trimmedBrand || !powerSource) {
      Alert.alert('Missing details', 'Add a brand and power source before saving.');
      return;
    }

    setBusyAction('save');
    try {
      const driveForType = type === 'mower' ? driveType : undefined;
      if (isEdit) {
        await equipmentRepository.update(editId, {
          type,
          brand: trimmedBrand,
          model: trimmedModel,
          nickname, // blank clears via normalization
          powerSource,
          driveType: driveForType,
        });
      } else {
        await equipmentRepository.add({
          type,
          brand: trimmedBrand,
          model: trimmedModel,
          nickname,
          powerSource,
          driveType: driveForType,
        });
      }
      navigation.goBack();
    } catch {
      setBusyAction(null);
      Alert.alert('Could not save', 'Please try again.');
    }
  }, [busy, brand, model, nickname, powerSource, type, driveType, isEdit, editId, navigation]);

  const handleDelete = useCallback(() => {
    if (!isEdit || busy) return;
    Alert.alert('Delete this equipment?', 'This permanently removes it from your garage.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusyAction('delete');
          try {
            await equipmentRepository.delete(editId);
            navigation.goBack();
          } catch {
            setBusyAction(null);
            Alert.alert('Could not delete this equipment', 'Please try again.');
          }
        },
      },
    ]);
  }, [isEdit, busy, editId, navigation]);

  if (loading) return <View style={styles.container} />;

  if (loadFailed) {
    return (
      <ErrorState
        onRetry={() => {
          setLoadFailed(false);
          setLoading(true);
          setLoadAttempt((n) => n + 1);
        }}
      />
    );
  }

  if (notFound) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.gone}>This equipment is no longer in your garage.</Text>
        <Button label="Back to garage" variant="text" onPress={() => navigation.goBack()} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
    >
      <Card style={styles.card}>
        <View style={styles.field}>
          <Text style={styles.label}>Type</Text>
          <SegmentedControl
            options={EQUIPMENT_TYPES}
            value={type}
            onChange={handleTypeChange}
            disabled={busy}
            accessibilityLabel="Equipment type"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Brand</Text>
          <TextInput
            style={styles.input}
            value={brand}
            onChangeText={setBrand}
            placeholder="e.g. Toro"
            placeholderTextColor={colors.textMuted}
            editable={!busy}
            accessibilityLabel="Brand"
          />
          <ChipRow
            options={brandsForType(type)}
            selected={brand || undefined}
            onChange={(b) => setBrand(b ?? '')}
            disabled={busy}
            accessibilityLabel={(b) => `Brand ${b}`}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Model (optional)</Text>
          <TextInput
            style={styles.input}
            value={model}
            onChangeText={setModel}
            placeholder="e.g. Recycler 22"
            placeholderTextColor={colors.textMuted}
            editable={!busy}
            accessibilityLabel="Model"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Nickname (optional)</Text>
          <TextInput
            style={styles.input}
            value={nickname}
            onChangeText={setNickname}
            placeholder="e.g. Old Reliable"
            placeholderTextColor={colors.textMuted}
            editable={!busy}
            accessibilityLabel="Nickname"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Power source</Text>
          <SegmentedControl
            options={POWER_SOURCES}
            value={powerSource}
            onChange={(next) => {
              if (next !== undefined) setPowerSource(next); // required: never cleared
            }}
            disabled={busy}
            accessibilityLabel="Power source"
          />
        </View>

        {/* Mowers only: removed, not disabled, for other types. */}
        {type === 'mower' ? (
          <View style={styles.field}>
            <Text style={styles.label}>Drive type (optional)</Text>
            <SegmentedControl
              options={DRIVE_TYPES}
              value={driveType}
              onChange={setDriveType}
              clearable
              disabled={busy}
              accessibilityLabel="Drive type"
            />
          </View>
        ) : null}
      </Card>

      <View style={styles.actions}>
        <Button
          label={busyAction === 'save' ? 'Saving...' : 'Save equipment'}
          variant="primary"
          fullWidth
          disabled={busy}
          onPress={handleSave}
        />

        {isEdit ? (
          <Pressable
            onPress={handleDelete}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Delete equipment"
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [
              styles.deleteButton,
              pressed && styles.pressed,
              busy && styles.disabled,
            ]}
          >
            <Text style={styles.deleteText}>Delete equipment</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    flexGrow: 1,
  },
  card: { gap: 20 },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
  gone: { fontSize: typography.body, color: colors.textSecondary, textAlign: 'center' },
  field: { gap: spacing.sm },
  label: {
    fontSize: typography.fieldLabel,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  input: {
    height: 47,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    fontSize: typography.body,
    color: colors.ink,
  },
  actions: { marginTop: spacing.lg, gap: spacing.sm },
  deleteButton: {
    height: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { color: colors.destructive, fontSize: typography.body, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
});
