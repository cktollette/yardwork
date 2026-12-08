import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import EquipmentFormScreen from './EquipmentFormScreen';

// Mock the repository so nothing touches storage and we can assert on writes.
jest.mock('./asyncStorageRepositories', () => ({
  equipmentRepository: {
    list: jest.fn(),
    getById: jest.fn(),
    add: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn(),
  },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { equipmentRepository } = require('./asyncStorageRepositories');

const navigation = { setOptions: jest.fn(), goBack: jest.fn(), navigate: jest.fn() };

function renderAddForm(): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      // Add mode: no route params.
      <EquipmentFormScreen
        navigation={navigation as never}
        route={{ params: undefined } as never}
      />,
    );
  });
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('EquipmentFormScreen validation', () => {
  it('does not persist and shows an error when brand or power source is missing', async () => {
    const tree = renderAddForm();

    await act(async () => {
      // Press Save with an empty brand and no power source (model still optional).
      tree.root.findByProps({ label: 'Save equipment' }).props.onPress();
    });

    expect(Alert.alert).toHaveBeenCalledWith(
      'Missing details',
      expect.stringContaining('brand'),
    );
    expect(equipmentRepository.add).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('persists with the model omitted — model is optional at entry', async () => {
    const tree = renderAddForm();

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Brand' }).props.onChangeText('Honda');
      // Model deliberately left blank.
    });
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Gas' }).props.onPress();
    });

    await act(async () => {
      tree.root.findByProps({ label: 'Save equipment' }).props.onPress();
    });

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(equipmentRepository.add).toHaveBeenCalledTimes(1);
    expect(equipmentRepository.add).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'mower', brand: 'Honda', powerSource: 'gas' }),
    );
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('persists when brand, model, and power source are all provided', async () => {
    const tree = renderAddForm();

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Brand' }).props.onChangeText('Toro');
      tree.root.findByProps({ accessibilityLabel: 'Model' }).props.onChangeText('Recycler 22');
    });
    act(() => {
      // Power source segment (SegmentedControl radio labeled "Gas").
      tree.root.findByProps({ accessibilityLabel: 'Gas' }).props.onPress();
    });

    await act(async () => {
      tree.root.findByProps({ label: 'Save equipment' }).props.onPress();
    });

    expect(equipmentRepository.add).toHaveBeenCalledTimes(1);
    expect(equipmentRepository.add).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'mower',
        brand: 'Toro',
        model: 'Recycler 22',
        powerSource: 'gas',
      }),
    );
    expect(navigation.goBack).toHaveBeenCalled();
  });
});

function renderEditForm(id = 'eq-1'): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <EquipmentFormScreen navigation={navigation as never} route={{ params: { equipmentId: id } } as never} />,
    );
  });
  return tree;
}
const flush = () => act(async () => {});
const radio = (tree: ReactTestRenderer, label: string) =>
  tree.root.find((n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === label);
const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());

const SAVED = {
  id: 'eq-1',
  type: 'mower',
  brand: 'Toro',
  model: 'Recycler 22',
  powerSource: 'gas',
  driveType: 'self_propelled',
  catalogId: null,
  createdAt: 0,
};

describe('EquipmentFormScreen redesign (phase 5)', () => {
  it('labels are sentence case, and the drive type segment reads Self-prop.', () => {
    const tree = renderAddForm();
    const out = json(tree);
    for (const l of ['"Type"', '"Brand"', '"Model (optional)"', '"Nickname (optional)"', '"Power source"', '"Drive type (optional)"', '"Self-prop."']) {
      expect(out).toContain(l);
    }
    expect(radio(tree, 'Self-propelled')).toBeTruthy();
  });

  it('drive type is mowers only, and changing the type drops a chosen one', async () => {
    equipmentRepository.getById.mockResolvedValue(SAVED);
    const tree = renderEditForm();
    await flush();
    expect(radio(tree, 'Self-propelled').props.accessibilityState.selected).toBe(true);
    act(() => radio(tree, 'Trimmer').props.onPress());
    expect(json(tree)).not.toContain('Drive type (optional)');
    act(() => radio(tree, 'Mower').props.onPress());
    expect(radio(tree, 'Self-propelled').props.accessibilityState.selected).toBe(false);
  });

  it('tapping the chosen drive type clears it; type and power source cannot be cleared', async () => {
    equipmentRepository.getById.mockResolvedValue(SAVED);
    const tree = renderEditForm();
    await flush();
    act(() => radio(tree, 'Self-propelled').props.onPress());
    expect(radio(tree, 'Self-propelled').props.accessibilityState.selected).toBe(false);
    act(() => radio(tree, 'Gas').props.onPress());
    expect(radio(tree, 'Gas').props.accessibilityState.selected).toBe(true);
    act(() => radio(tree, 'Mower').props.onPress());
    expect(radio(tree, 'Mower').props.accessibilityState.selected).toBe(true);
    await act(async () => {
      tree.root.findByProps({ label: 'Save equipment' }).props.onPress();
    });
    expect(equipmentRepository.update).toHaveBeenCalledWith(
      'eq-1',
      expect.objectContaining({ driveType: undefined, powerSource: 'gas', type: 'mower' }),
    );
  });

  it('a save failure says Could not save and leaves the form open', async () => {
    equipmentRepository.add.mockRejectedValueOnce(new Error('write failed'));
    const tree = renderAddForm();
    act(() => tree.root.findByProps({ accessibilityLabel: 'Brand' }).props.onChangeText('Toro'));
    act(() => radio(tree, 'Gas').props.onPress());
    await act(async () => {
      tree.root.findByProps({ label: 'Save equipment' }).props.onPress();
    });
    expect(Alert.alert).toHaveBeenCalledWith('Could not save', 'Please try again.');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ label: 'Save equipment' }).props.disabled).toBe(false);
  });

  it('edit mode has Delete equipment; its failure says so', async () => {
    equipmentRepository.getById.mockResolvedValue(SAVED);
    equipmentRepository.delete.mockRejectedValueOnce(new Error('nope'));
    const tree = renderEditForm();
    await flush();
    act(() => tree.root.findByProps({ accessibilityLabel: 'Delete equipment' }).props.onPress());
    const [title, , buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Delete this equipment?');
    await act(async () => {
      await buttons[1].onPress();
    });
    expect(Alert.alert).toHaveBeenLastCalledWith('Could not delete this equipment', 'Please try again.');
  });

  it('not found shows the copy and Back to garage', async () => {
    equipmentRepository.getById.mockResolvedValue(null);
    const tree = renderEditForm('gone');
    await flush();
    expect(json(tree)).toContain('This equipment is no longer in your garage.');
    act(() => tree.root.findByProps({ label: 'Back to garage' }).props.onPress());
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('a failed read shows the error state, and Retry reads again', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    equipmentRepository.getById.mockRejectedValueOnce(new Error('read failed'));
    const tree = renderEditForm();
    await flush();
    expect(json(tree)).toContain('Retry');
    equipmentRepository.getById.mockResolvedValue(SAVED);
    await act(async () => {
      tree.root.findByProps({ label: 'Retry' }).props.onPress();
    });
    await flush();
    expect(json(tree)).toContain('Toro');
    warn.mockRestore();
  });

  it('the keyboard insets the scroll view, and copy is ASCII', () => {
    const tree = renderAddForm();
    const scroll = tree.root.find((n) => n.props.automaticallyAdjustKeyboardInsets === true);
    expect(scroll).toBeTruthy();
    // eslint-disable-next-line no-control-regex
    expect(json(tree)).toMatch(/^[\x00-\x7F]*$/);
  });
});

it('a running delete does not relabel Save as Saving...', async () => {
  equipmentRepository.getById.mockResolvedValue(SAVED);
  equipmentRepository.delete.mockReturnValue(new Promise(() => {}));
  const tree = renderEditForm();
  await flush();
  act(() => tree.root.findByProps({ accessibilityLabel: 'Delete equipment' }).props.onPress());
  const buttons = (Alert.alert as jest.Mock).mock.calls[0][2];
  await act(async () => {
    buttons[1].onPress();
  });
  const save = tree.root.findByProps({ label: 'Save equipment' });
  expect(save.props.disabled).toBe(true);
  expect(tree.root.findByProps({ accessibilityLabel: 'Brand' }).props.editable).toBe(false);
});

