import { act, create } from 'react-test-renderer';
import { isDisplayFontAvailable, setDisplayFontAvailable } from './displayFont';
import { DISPLAY_FONT_TIMEOUT_MS, useDisplayFont } from './useDisplayFont';

jest.mock('expo-font', () => ({ useFonts: jest.fn() }));
const { useFonts } = require('expo-font');

let ready: boolean | null = null;
function Probe() {
  ready = useDisplayFont();
  return null;
}
const render = () => act(() => void create(<Probe />));

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  ready = null;
  setDisplayFontAvailable(false);
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  warn.mockRestore();
});

describe('useDisplayFont (D-131)', () => {
  it('loading: not ready, font unavailable', () => {
    useFonts.mockReturnValue([false, null]);
    render();
    expect(ready).toBe(false);
    expect(isDisplayFontAvailable()).toBe(false);
  });

  it('loaded: ready, font available', () => {
    useFonts.mockReturnValue([true, null]);
    render();
    expect(ready).toBe(true);
    expect(isDisplayFontAvailable()).toBe(true);
  });

  it('error: ready on the fallback, dev-logged', () => {
    useFonts.mockReturnValue([false, new Error('bad font')]);
    render();
    expect(ready).toBe(true);
    expect(isDisplayFontAvailable()).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  it('a hung load opens on the fallback after the timeout', () => {
    useFonts.mockReturnValue([false, null]);
    render();
    expect(ready).toBe(false);
    act(() => jest.advanceTimersByTime(DISPLAY_FONT_TIMEOUT_MS));
    expect(ready).toBe(true);
    expect(isDisplayFontAvailable()).toBe(false);
  });
});
