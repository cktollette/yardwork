import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Modal } from 'react-native';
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
