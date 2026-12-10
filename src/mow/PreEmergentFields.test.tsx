import { AccessibilityInfo } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import PreEmergentFields, {
  RATE_ERROR,
  showRateError,
  type PreEmergentFormState,
} from './PreEmergentFields';

describe('showRateError', () => {
  it('does not flag a rate still being typed while the field has focus', () => {
    for (const text of ['0', '0.', '.', '0.0', '00']) {
      expect(showRateError(text, true)).toBe(false);
      expect(showRateError(text, false)).toBe(true);
    }
  });
  it('flags anything else at once, and never a good rate or an empty field', () => {
    expect(showRateError('abc', true)).toBe(true);
    expect(showRateError('120', true)).toBe(true);
    expect(showRateError('0.37', false)).toBe(false);
    expect(showRateError('', false)).toBe(false);
  });
});

describe('PreEmergentFields', () => {
  const EMPTY: PreEmergentFormState = {
    product: '',
    rateText: '',
    unit: 'lb_per_k',
    wateredIn: undefined,
  };

  function Harness({ initial, onChange }: { initial: PreEmergentFormState; onChange: jest.Mock }) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const React = require('react');
    const [value, setValue] = React.useState(initial);
    return (
      <PreEmergentFields
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }

  async function render(initial = EMPTY): Promise<{ t: ReactTestRenderer; onChange: jest.Mock }> {
    const onChange = jest.fn();
    let t!: ReactTestRenderer;
    await act(async () => {
      t = create(<Harness initial={initial} onChange={onChange} />);
    });
    return { t, onChange };
  }
  const rate = (t: ReactTestRenderer) => t.root.findByProps({ accessibilityLabel: 'Rate' });
  const hasError = (t: ReactTestRenderer) =>
    t.root.findAllByProps({ testID: 'rate-error' }).length > 0;

  it('typing 0.37 never shows the line; leaving it at 0 does, and says it once to VoiceOver', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    const { t } = await render();
    await act(async () => rate(t).props.onFocus());
    for (const text of ['0', '0.', '0.3', '0.37']) {
      await act(async () => rate(t).props.onChangeText(text));
      expect(hasError(t)).toBe(false);
    }
    await act(async () => rate(t).props.onChangeText('0'));
    await act(async () => rate(t).props.onBlur());
    expect(hasError(t)).toBe(true);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(RATE_ERROR);
    announce.mockRestore();
  });

  it('tapping the chosen watered-in answer clears it', async () => {
    const { t, onChange } = await render();
    const yes = () =>
      t.root.findAll(
        (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'Yes',
      )[0];
    await act(async () => yes().props.onPress());
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ wateredIn: true }));
    await act(async () => yes().props.onPress());
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ wateredIn: undefined }));
  });

  it('No answers false, and the unit chips choose one unit', async () => {
    const { t, onChange } = await render();
    const no = t.root.findAll(
      (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === 'No',
    )[0];
    await act(async () => no.props.onPress());
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ wateredIn: false }));
    await act(async () => t.root.findByProps({ label: 'fl oz' }).props.onPress());
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ unit: 'floz_per_k' }));
  });
});
