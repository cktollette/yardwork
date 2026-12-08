import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Button from '../components/Button';
import GarageScreen from './GarageScreen';

// Run the focus effect once, like a mount effect.
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const React = require('react');
    React.useEffect(cb, []);
  },
}));
jest.mock('./asyncStorageRepositories', () => ({
  equipmentRepository: { list: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { equipmentRepository } = require('./asyncStorageRepositories');

const navigation = { navigate: jest.fn() };

async function renderGarage(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<GarageScreen navigation={navigation as never} route={{} as never} />);
  });
  await act(async () => {});
  return tree;
}

beforeEach(() => jest.clearAllMocks());

describe('GarageScreen', () => {
  it('renders the empty state when there is no equipment', async () => {
    equipmentRepository.list.mockResolvedValue([]);

    const json = JSON.stringify((await renderGarage()).toJSON());
    expect(json).toContain('No equipment yet');
  });

  it('renders the error state (not an eternal blank) when the read rejects', async () => {
    equipmentRepository.list.mockRejectedValue(new Error('read failed'));

    const json = JSON.stringify((await renderGarage()).toJSON());
    expect(json).toContain("Couldn't load");
    expect(json).toContain('Retry');
  });

  const item = (over: Record<string, unknown>) => ({
    id: 'x',
    type: 'mower',
    brand: 'Toro',
    model: 'Recycler 22',
    powerSource: 'gas',
    catalogId: null,
    createdAt: 0,
    ...over,
  });

  it('the empty state has its copy and one Add equipment button', async () => {
    equipmentRepository.list.mockResolvedValue([]);
    const tree = await renderGarage();
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Add your mower, trimmer, and other tools to build your garage.');
    expect(tree.root.findAllByType(Button).map((b) => b.props.label)).toEqual(['Add equipment']);
  });

  it('groups by type in the fixed order under singular eyebrows, Add equipment last', async () => {
    equipmentRepository.list.mockResolvedValue([
      item({ id: 'b', type: 'blower', brand: 'EGO', powerSource: 'battery' }),
      item({ id: 'm1', type: 'mower' }),
      item({ id: 'm2', type: 'mower', brand: 'Honda', model: 'HRN' }),
      item({ id: 't', type: 'trimmer', brand: 'Stihl' }),
    ]);
    const tree = await renderGarage();
    const groups = tree.root
      .findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('garage-group-') && typeof n.type === 'string')
      .map((n) => n.props.testID);
    expect(groups).toEqual(['garage-group-mower', 'garage-group-trimmer', 'garage-group-blower']);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('"MOWER"');
    expect(json).not.toContain('"MOWERS"');
    expect(json).not.toContain('EDGER');
    // Add equipment comes after the last card.
    expect(json.indexOf('Add equipment')).toBeGreaterThan(json.indexOf('EGO'));
  });

  it('tapping a card opens it in the form; Add opens a new one', async () => {
    equipmentRepository.list.mockResolvedValue([item({ id: 'm1' })]);
    const tree = await renderGarage();
    act(() => {
      tree.root.find((n) => n.props.accessibilityRole === 'button' && n.props.accessibilityHint === 'Opens the equipment form').props.onPress();
    });
    expect(navigation.navigate).toHaveBeenLastCalledWith('EquipmentForm', { equipmentId: 'm1' });
    act(() => tree.root.findByType(Button).props.onPress());
    expect(navigation.navigate).toHaveBeenLastCalledWith('EquipmentForm');
  });
});

