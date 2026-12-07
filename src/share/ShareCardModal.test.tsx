import { Alert } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Button from '../components/Button';
import ShareCardModal from './ShareCardModal';
import type { ShareCardModel } from './shareCardModel';

jest.mock('./captureAndShare', () => ({ captureAndShare: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { captureAndShare } = require('./captureAndShare');

const MODEL: ShareCardModel = {
  sheetTitle: 'Share mow',
  dateLabel: 'Jul 22, 2026',
  eyebrow: 'MOW TIME',
  heroValue: '30:00',
  heroUnit: null,
  stats: [{ value: '72F', label: 'temp' }],
  footerLabel: 'Mower',
  artZones: [],
  backgroundPhotoUri: null,
};

function render(model: ShareCardModel, onClose = jest.fn()): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ShareCardModal model={model} onClose={onClose} />);
  });
  return tree;
}

const button = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAllByType(Button).find((b) => b.props.label === label)!;

describe('ShareCardModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('is a sheet with a grabber, the job title, and the preview on the ground panel', () => {
    const tree = render(MODEL);
    const out = JSON.stringify(tree.toJSON());
    expect(out).toContain('Share mow');
    expect(tree.root.findAll((n) => n.props.testID === 'sheet-grabber')).not.toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === 'share-preview-panel')).not.toHaveLength(0);
    const leaf = render({ ...MODEL, sheetTitle: 'Share leaf cleanup' });
    expect(JSON.stringify(leaf.toJSON())).toContain('Share leaf cleanup');
  });

  it('Share hands off to captureAndShare; a shown or cancelled share sheet is not a failure', async () => {
    captureAndShare.mockResolvedValue(true);
    const onClose = jest.fn();
    const tree = render(MODEL, onClose);
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(captureAndShare).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('a failed capture or share says so and leaves the sheet open', async () => {
    captureAndShare.mockResolvedValue(false);
    const onClose = jest.fn();
    const tree = render(MODEL, onClose);
    await act(async () => {
      button(tree, 'Share').props.onPress();
    });
    expect(Alert.alert).toHaveBeenCalledWith('Could not share', 'Please try again.');
    expect(onClose).not.toHaveBeenCalled();
    // The button is usable again.
    expect(button(tree, 'Share').props.disabled).toBe(false);
    expect(button(tree, 'Share').props.label).toBe('Share');
  });

  it('Close invokes onClose without sharing', () => {
    const onClose = jest.fn();
    const tree = render(MODEL, onClose);
    act(() => {
      button(tree, 'Close').props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(captureAndShare).not.toHaveBeenCalled();
  });
});
