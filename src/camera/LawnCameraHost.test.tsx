import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Alert, Modal } from 'react-native';
import LawnCameraHost from './LawnCameraHost';
import { takeLawnPhoto } from './lawnCamera';

jest.mock('./LawnCameraScreen', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: object) => React.createElement(View, { ...props, testID: 'screen' }),
  };
});
jest.mock('expo-camera', () => ({
  Camera: { requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }) },
}));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('../mow/asyncStorageRepositories', () => ({
  mowRepository: { listMows: jest.fn().mockResolvedValue([]) },
}));

describe('LawnCameraHost (D-124)', () => {
  it('shows the camera for a request and hands its answer back', async () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<LawnCameraHost />);
    });
    expect(tree.root.findByType(Modal).props.visible).toBe(false);

    let result!: Promise<string | undefined>;
    await act(async () => {
      result = takeLawnPhoto('before');
    });
    expect(tree.root.findByType(Modal).props.visible).toBe(true);
    const screen = tree.root.findByProps({ testID: 'screen' });
    expect(screen.props.slot).toBe('before');
    expect(screen.props.reference).toBeNull();

    await act(async () => {
      screen.props.onDone('file:///tmp/shot.jpg');
    });
    await expect(result).resolves.toBe('file:///tmp/shot.jpg');
    expect(tree.root.findByType(Modal).props.visible).toBe(false);
  });

  it('a camera that fails to start closes, then says so once dismissed', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<LawnCameraHost />);
    });
    let result!: Promise<string | undefined>;
    await act(async () => {
      result = takeLawnPhoto('before');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'screen' }).props.onFailed();
    });
    await expect(result).resolves.toBeUndefined();
    const modal = tree.root.findByType(Modal);
    expect(modal.props.visible).toBe(false);
    // The Alert waits for the dismissal (the jest Modal draws nothing while hidden).
    expect(Alert.alert).not.toHaveBeenCalled();
    act(() => modal.props.onDismiss());
    expect(Alert.alert).toHaveBeenCalledWith(
      'Camera unavailable',
      'Choose a photo from your library instead.',
    );
    expect(tree.root.findAll((n) => n.props.testID === 'screen')).toHaveLength(0);
  });

  it('unmounting the host answers an open request, so the next one is not refused', async () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<LawnCameraHost />);
    });
    let result!: Promise<string | undefined>;
    await act(async () => {
      result = takeLawnPhoto('before');
    });
    act(() => tree.unmount());
    await expect(result).resolves.toBeUndefined();
    act(() => {
      tree = create(<LawnCameraHost />);
    });
    let next!: Promise<string | undefined>;
    await act(async () => {
      next = takeLawnPhoto('after');
    });
    expect(tree.root.findByType(Modal).props.visible).toBe(true);
    await act(async () => {
      tree.root.findByType(Modal).props.onRequestClose();
    });
    await expect(next).resolves.toBeUndefined();
  });

  it('the system back gesture closes it with no photo', async () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<LawnCameraHost />);
    });
    let result!: Promise<string | undefined>;
    await act(async () => {
      result = takeLawnPhoto('after');
    });
    await act(async () => {
      tree.root.findByType(Modal).props.onRequestClose();
    });
    await expect(result).resolves.toBeUndefined();
  });
});
