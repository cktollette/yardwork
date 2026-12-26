import { Alert, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { colors } from '../theme';
import LawnCameraScreen, { FIRST_RUN_CAPTION, GHOST_OPACITY } from './LawnCameraScreen';
import type { ReferencePhoto } from './referencePhoto';

const mockTakePicture = jest.fn();
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  class CameraView extends React.Component {
    takePictureAsync(options: unknown) {
      return mockTakePicture(options);
    }
    render() {
      return React.createElement(View, { ...this.props, testID: 'camera-preview' });
    }
  }
  return { CameraView };
});
const mockDelete = jest.fn();
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({ delete: mockDelete })),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));

const LAST: ReferencePhoto = { uri: 'file:///app/mow-photos/last.jpg', source: 'last' };

function render(reference: ReferencePhoto | null, onDone = jest.fn(), onFailed = jest.fn()) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <LawnCameraScreen slot="after" reference={reference} onDone={onDone} onFailed={onFailed} />,
    );
  });
  return { tree, onDone, onFailed };
}

const byId = (tree: ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const press = (tree: ReactTestRenderer, id: string) =>
  tree.root.findAll((n) => n.props.testID === id)[0].props.onPress();
const json = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());

async function shoot(tree: ReactTestRenderer) {
  await act(async () => {
    press(tree, 'camera-shutter');
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockTakePicture.mockResolvedValue({ uri: 'file:///tmp/shot.jpg' });
});

describe('LawnCameraScreen (D-124)', () => {
  it('with a reference: the ghost at 35 percent over a 3:4 viewfinder, toggle on, caption', () => {
    const { tree } = render(LAST);
    const finder = StyleSheet.flatten(
      tree.root.findByProps({ testID: 'camera-viewfinder' }).props.style,
    );
    expect(finder.width).toBe(390);
    expect(finder.height).toBe(520);
    const ghost = tree.root.findByProps({ testID: 'camera-ghost' });
    expect(ghost.props.source).toEqual({ uri: LAST.uri });
    expect(ghost.props.resizeMode).toBe('cover');
    expect(StyleSheet.flatten(ghost.props.style).opacity).toBe(GHOST_OPACITY);
    const toggle = tree.root.findByProps({ testID: 'camera-ghost-toggle' });
    expect(toggle.props.accessibilityRole).toBe('switch');
    expect(toggle.props.accessibilityLabel).toBe('Show last photo');
    expect(toggle.props.accessibilityState).toEqual({ checked: true });
    expect(StyleSheet.flatten(toggle.props.style).backgroundColor).toBe(colors.greenLight);
    expect(json(tree)).toContain('Line up with your last photo.');
    expect(json(tree)).toContain('"After"');
  });

  it('after this mow\'s Before, the caption names the Before photo', () => {
    const { tree } = render({ uri: 'file:///b.jpg', source: 'before' });
    expect(json(tree)).toContain('Line up with your Before photo.');
  });

  it('the toggle hides and shows the ghost; off is an outline pill', () => {
    const { tree } = render(LAST);
    act(() => press(tree, 'camera-ghost-toggle'));
    expect(byId(tree, 'camera-ghost')).toHaveLength(0);
    const toggle = tree.root.findByProps({ testID: 'camera-ghost-toggle' });
    expect(toggle.props.accessibilityState).toEqual({ checked: false });
    expect(StyleSheet.flatten(toggle.props.style).borderColor).toBe(colors.cameraControlEdge);
    expect(StyleSheet.flatten(toggle.findByType(Text).props.style).color).toBe(colors.textOnColor);
    act(() => press(tree, 'camera-ghost-toggle'));
    expect(byId(tree, 'camera-ghost')).toHaveLength(1);
  });

  it('no reference: no ghost, no toggle, the first-run caption', () => {
    const { tree } = render(null);
    expect(byId(tree, 'camera-ghost')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === 'camera-ghost-toggle')).toHaveLength(0);
    expect(json(tree)).toContain(FIRST_RUN_CAPTION);
  });

  it('the shutter captures at full quality with orientation applied and no EXIF', async () => {
    const { tree } = render(LAST);
    await shoot(tree);
    expect(mockTakePicture).toHaveBeenCalledWith({
      quality: 1,
      exif: false,
      skipProcessing: false,
    });
    // The frozen frame replaces the preview, with no ghost over it.
    expect(tree.root.findByProps({ testID: 'camera-frozen' }).props.source).toEqual({
      uri: 'file:///tmp/shot.jpg',
    });
    expect(byId(tree, 'camera-ghost')).toHaveLength(0);
    expect(json(tree)).toContain('Retake');
    expect(json(tree)).toContain('Use photo');
  });

  it('Use photo answers the captured URI', async () => {
    const { tree, onDone } = render(LAST);
    await shoot(tree);
    act(() => press(tree, 'camera-use'));
    expect(onDone).toHaveBeenCalledWith('file:///tmp/shot.jpg');
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('Retake goes back to live and deletes the discarded frame', async () => {
    const { tree, onDone } = render(LAST);
    await shoot(tree);
    act(() => press(tree, 'camera-retake'));
    expect(byId(tree, 'camera-frozen')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === 'camera-preview').length).toBeGreaterThan(0);
    expect(byId(tree, 'camera-ghost')).toHaveLength(1);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('Close answers undefined and keeps nothing, live or frozen', async () => {
    const live = render(LAST);
    act(() => press(live.tree, 'camera-close'));
    expect(live.onDone).toHaveBeenCalledWith(undefined);
    const frozen = render(LAST);
    await shoot(frozen.tree);
    act(() => press(frozen.tree, 'camera-close'));
    expect(frozen.onDone).toHaveBeenCalledWith(undefined);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(
      frozen.tree.root.findByProps({ testID: 'camera-close' }).props.accessibilityLabel,
    ).toBe('Close camera');
  });

  it('a failed capture says so and stays live', async () => {
    mockTakePicture.mockRejectedValue(new Error('busy'));
    const { tree, onDone } = render(LAST);
    await shoot(tree);
    expect(Alert.alert).toHaveBeenCalledWith('Could not take the photo', 'Please try again.');
    expect(byId(tree, 'camera-frozen')).toHaveLength(0);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a camera that fails to start reports it once (the host closes and says so)', () => {
    const { tree, onDone, onFailed } = render(LAST);
    const preview = tree.root.findAll((n) => n.props.testID === 'camera-preview')[0];
    act(() => {
      preview.props.onMountError({ message: 'no camera' });
      preview.props.onMountError({ message: 'no camera' });
    });
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('two shutter taps in one frame capture once', async () => {
    let finish!: (v: { uri: string }) => void;
    mockTakePicture.mockReturnValue(new Promise((r) => (finish = r)));
    const { tree } = render(LAST);
    act(() => {
      press(tree, 'camera-shutter');
      press(tree, 'camera-shutter');
    });
    expect(mockTakePicture).toHaveBeenCalledTimes(1);
    await act(async () => finish({ uri: 'file:///tmp/shot.jpg' }));
  });

  it('a capture that lands after Close is deleted, not shown', async () => {
    let finish!: (v: { uri: string }) => void;
    mockTakePicture.mockReturnValue(new Promise((r) => (finish = r)));
    const { tree, onDone } = render(LAST);
    act(() => press(tree, 'camera-shutter'));
    act(() => press(tree, 'camera-close'));
    await act(async () => finish({ uri: 'file:///tmp/late.jpg' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(undefined);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(byId(tree, 'camera-frozen')).toHaveLength(0);
  });

  it('the viewfinder alone is centered; the caption sits 12 under it', () => {
    const { tree } = render(LAST);
    const caption = tree.root
      .findAll((n) => (n.type as unknown) === 'Text')
      .find((n) => n.props.children === 'Line up with your last photo.')!;
    // (844 + 520) / 2 + 12
    expect(StyleSheet.flatten(caption.props.style).top).toBe(694);
  });

  it('the back camera at 1x with the flash off', () => {
    const { tree } = render(LAST);
    const preview = tree.root.findAll((n) => n.props.testID === 'camera-preview')[0];
    expect(preview.props.facing).toBe('back');
    expect(preview.props.zoom).toBe(0);
    expect(preview.props.flash).toBe('off');
  });

  it('copy is ASCII only', () => {
    expect(/[^\x00-\x7F]/.test(json(render(LAST).tree) + json(render(null).tree))).toBe(false);
  });
});
