import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Chevron from '../components/Chevron';
import Pill from '../components/Pill';
import EquipmentCard from './EquipmentCard';
import type { Equipment } from './models';

function makeEquipment(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: 'eq-1',
    type: 'mower',
    brand: 'Toro',
    model: 'Recycler 22',
    powerSource: 'gas',
    driveType: 'self_propelled',
    catalogId: null,
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => n.props.children)
    .filter((c) => typeof c === 'string');
const pills = (tree: ReactTestRenderer) => tree.root.findAllByType(Pill).map((p) => p.props.label);

describe('EquipmentCard', () => {
  it('with a nickname: the nickname, then Brand Model under it, then pills', () => {
    const tree = render(<EquipmentCard equipment={makeEquipment({ nickname: 'Old Reliable' })} />);
    expect(texts(tree).slice(0, 2)).toEqual(['Old Reliable', 'Toro Recycler 22']);
    expect(pills(tree)).toEqual(['Gas', 'Self-propelled']);
  });

  it('without a nickname: Brand Model once, no second line', () => {
    const tree = render(<EquipmentCard equipment={makeEquipment()} />);
    expect(texts(tree).filter((t) => t === 'Toro Recycler 22')).toHaveLength(1);
  });

  it('shows the brand alone when the model is absent (no "undefined")', () => {
    const json = JSON.stringify(
      render(
        <EquipmentCard equipment={makeEquipment({ nickname: undefined, model: undefined })} />,
      ).toJSON(),
    );
    expect(json).toContain('Toro');
    expect(json).not.toContain('undefined');
  });

  it('omits the drive type pill when there is none, and never repeats the type', () => {
    const tree = render(
      <EquipmentCard equipment={makeEquipment({ type: 'blower', driveType: undefined })} />,
    );
    expect(pills(tree)).toEqual(['Gas']);
    expect(JSON.stringify(tree.toJSON())).not.toContain('Blower');
  });

  it('a pressable card has a chevron and a label that carries its content', () => {
    const onPress = jest.fn();
    const tree = render(
      <EquipmentCard equipment={makeEquipment({ nickname: 'Old Reliable' })} onPress={onPress} />,
    );
    expect(tree.root.findAllByType(Chevron)).toHaveLength(1);
    const button = tree.root.find((n) => n.props.accessibilityRole === 'button' && n.props.onPress);
    expect(button.props.accessibilityLabel).toBe('Old Reliable, Toro Recycler 22, Gas, Self-propelled');
    act(() => button.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a card with no onPress has no chevron', () => {
    expect(render(<EquipmentCard equipment={makeEquipment()} />).root.findAllByType(Chevron)).toHaveLength(0);
  });
});
