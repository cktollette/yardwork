import { BAGS_DEFAULT, BAGS_MAX, BAGS_MIN, formatBags, stepBags } from './bags';
import StepperField from './StepperField';

type Props = {
  /** Current bag count, or undefined when unset. */
  value: number | undefined;
  /**
   * Value applied when `Add` is pressed (seed-on-tap). Falls back to
   * BAGS_DEFAULT when omitted/undefined. Nullish fallback, so a seed of `0`
   * seeds `0` rather than the default.
   */
  seed?: number;
  /** Set a new count, or clear it back to unset with `undefined`. */
  onChange: (value: number | undefined) => void;
  disabled?: boolean;
  /**
   * What the bags hold: `clippings` on a mow (the default), `leaves` on a leaf
   * cleanup. Copy only; the stored field is the same `clippingBags` count.
   */
  contents?: 'clippings' | 'leaves';
};

/**
 * Clippings-bags row. Skippable by design and, unlike HocField, it does NOT
 * pre-fill: it starts on the outline `Add` pill, and only on tap seeds
 * `seed ?? BAGS_DEFAULT`. Once set it becomes a -/+ stepper over the 0 to 20
 * range, with a Clear action to return to unset. Value logic lives in bags.ts;
 * this is presentation only.
 */
export default function BagsField({
  value,
  seed,
  onChange,
  disabled = false,
  contents = 'clippings',
}: Props) {
  const isSet = typeof value === 'number';
  const current = isSet ? (value as number) : BAGS_DEFAULT;
  const noun = contents === 'leaves' ? 'leaf bags' : 'clippings bags';
  const label = contents === 'leaves' ? 'Leaf bags' : 'Clippings bags';

  return (
    <StepperField
      label={label}
      noun={noun}
      valueText={isSet ? String(current) : undefined}
      valueAccessibilityLabel={`${label} ${formatBags(current)}`}
      addLabel="Add"
      addAccessibilityLabel={`Add ${noun}`}
      onAdd={() => onChange(seed ?? BAGS_DEFAULT)}
      onDecrease={() => onChange(stepBags(current, -1))}
      onIncrease={() => onChange(stepBags(current, 1))}
      onClear={() => onChange(undefined)}
      canDecrease={current > BAGS_MIN}
      canIncrease={current < BAGS_MAX}
      disabled={disabled}
    />
  );
}
