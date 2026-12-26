import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { colors } from '../theme';
import PhotoSlots, { type PhotoSlot } from './PhotoSlots';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const ImagePicker = require('expo-image-picker');
// Take photo opens Klippa's camera (D-124); its own tests cover the screen.
jest.mock('../camera/lawnCamera', () => ({ takeLawnPhoto: jest.fn() }));
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { takeLawnPhoto } = require('../camera/lawnCamera');

function render(node: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
}

type Node = ReturnType<ReactTestRenderer['root']['findByProps']>;
const tileStyle = (node: Node) => StyleSheet.flatten(node.props.style({ pressed: false }));
const texts = (node: Node): string[] =>
  node.findAll((n) => (n.type as unknown) === 'Text').map((n) => String(n.props.children));

/** Press a slot's affordance and then invoke one of the resulting action-sheet buttons. */
async function pressAddThenChoose(
  tree: ReactTestRenderer,
  addLabel: string,
  buttonText: string,
): Promise<void> {
  act(() => {
    tree.root.findByProps({ accessibilityLabel: addLabel }).props.onPress();
  });
  const spy = Alert.alert as jest.Mock;
  const buttons = spy.mock.calls[spy.mock.calls.length - 1][2] as Array<{
    text: string;
    onPress?: () => void | Promise<void>;
  }>;
  const button = buttons.find((b) => b.text === buttonText);
  if (!button) throw new Error(`No action-sheet button "${buttonText}"`);
  await act(async () => {
    await button.onPress?.();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true });
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
});

describe('PhotoSlots', () => {
  it('shows an Add tile for each empty slot under the PHOTOS eyebrow, with the caption', () => {
    const tree = render(<PhotoSlots before={undefined} after={undefined} onChange={() => {}} />);
    const before = tree.root.findByProps({ accessibilityLabel: 'Add before photo' });
    const after = tree.root.findByProps({ accessibilityLabel: 'Add after photo' });
    expect(tileStyle(before)).toMatchObject({
      height: 132,
      borderRadius: 10,
      backgroundColor: colors.background,
    });
    expect(texts(before)).toEqual(['+', 'Add before']);
    expect(texts(after)).toEqual(['+', 'Add after']);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('PHOTOS');
    expect(json).not.toContain('optional');
    expect(json).toContain('Your After photo becomes the background of your share card.');
  });

  it('a filled tile carries a Before / After tag and replaces on tap', async () => {
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///tmp/new.jpg' }],
    });
    const onChange = jest.fn();
    const tree = render(
      <PhotoSlots before={undefined} after={'file:///app/mow-photos/a.jpg'} onChange={onChange} />,
    );
    const replace = tree.root.findByProps({ accessibilityLabel: 'Replace after photo' });
    expect(tileStyle(replace).height).toBe(132);
    expect(texts(replace)).toEqual(['After']);

    await pressAddThenChoose(tree, 'Replace after photo', 'Choose from library');
    expect(onChange).toHaveBeenCalledWith('after', 'file:///tmp/new.jpg');
  });

  it('picks from the library and reports the temp URI for that slot', async () => {
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///tmp/lib.jpg' }],
    });
    const onChange = jest.fn<void, [PhotoSlot, string | undefined]>();
    const tree = render(<PhotoSlots before={undefined} after={undefined} onChange={onChange} />);

    await pressAddThenChoose(tree, 'Add before photo', 'Choose from library');

    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith('before', 'file:///tmp/lib.jpg');
  });

  it('Take photo opens Klippa\'s camera with the reference context, reports the URI', async () => {
    takeLawnPhoto.mockResolvedValue('file:///tmp/cam.jpg');
    const onChange = jest.fn();
    const tree = render(
      <PhotoSlots
        before={'file:///app/mow-photos/b.jpg'}
        after={undefined}
        onChange={onChange}
        referenceContext={{ sessionId: 'm1', startedAt: 1000 }}
      />,
    );

    await pressAddThenChoose(tree, 'Add after photo', 'Take photo');

    expect(takeLawnPhoto).toHaveBeenCalledWith('after', {
      sessionId: 'm1',
      startedAt: 1000,
      before: 'file:///app/mow-photos/b.jpg',
    });
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith('after', 'file:///tmp/cam.jpg');
  });

  it('a closed camera reports nothing', async () => {
    takeLawnPhoto.mockResolvedValue(undefined);
    const onChange = jest.fn();
    const tree = render(<PhotoSlots before={undefined} after={undefined} onChange={onChange} />);
    await pressAddThenChoose(tree, 'Add before photo', 'Take photo');
    expect(takeLawnPhoto).toHaveBeenCalledWith('before', { before: undefined });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('reports nothing when the picker is canceled', async () => {
    ImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });
    const onChange = jest.fn();
    const tree = render(<PhotoSlots before={undefined} after={undefined} onChange={onChange} />);

    await pressAddThenChoose(tree, 'Add before photo', 'Choose from library');

    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not launch or report when permission is denied', async () => {
    ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: false });
    const onChange = jest.fn();
    const tree = render(<PhotoSlots before={undefined} after={undefined} onChange={onChange} />);

    await pressAddThenChoose(tree, 'Add before photo', 'Choose from library');

    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders a filled slot as a thumbnail and clears it on Remove', () => {
    const onChange = jest.fn();
    const tree = render(
      <PhotoSlots before={'file:///app/mow-photos/b.jpg'} after={undefined} onChange={onChange} />,
    );
    // Thumbnail shows the stored URI…
    expect(tree.root.findByProps({ testID: 'photo-before' }).props.source).toEqual({
      uri: 'file:///app/mow-photos/b.jpg',
    });
    // …and the OTHER slot is still empty.
    expect(tree.root.findByProps({ accessibilityLabel: 'Add after photo' })).toBeTruthy();

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Remove before photo' }).props.onPress();
    });
    expect(onChange).toHaveBeenCalledWith('before', undefined);
  });
});
