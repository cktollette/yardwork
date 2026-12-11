import { AppState } from 'react-native';
import type { AnalyticsService } from './AnalyticsService';
import {
  analytics,
  applyConsent,
  createScreenTracker,
  initAnalytics,
  resetStartedForTests,
  startAnalytics,
} from './index';

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
  nativeBuildVersion: '18',
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function fakeService(): jest.Mocked<AnalyticsService> {
  return {
    track: jest.fn(),
    captureException: jest.fn().mockResolvedValue(undefined),
    flush: jest.fn().mockResolvedValue(undefined),
    setConsent: jest.fn().mockResolvedValue(undefined),
  };
}

afterEach(() => jest.restoreAllMocks());

describe('the wired singleton under test', () => {
  it('is off: nothing is sent from a development build or the test runner', async () => {
    const fetchSpy = jest.fn();
    (globalThis as { fetch: unknown }).fetch = fetchSpy;
    const listen = jest.spyOn(AppState, 'addEventListener');
    initAnalytics();
    analytics.track({ name: 'Application Opened', properties: { from_background: false } });
    await analytics.flush();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
  });
});

describe('startAnalytics', () => {
  function start() {
    const service = fakeService();
    let listener: (status: string) => void = () => {};
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _type: string,
      handler: (status: string) => void,
    ) => {
      listener = handler;
      return { remove };
    }) as never);
    const stop = startAnalytics(service);
    return { service, fire: (status: string) => listener(status), stop, remove };
  }

  it('records the launch and sends what is queued', () => {
    const { service } = start();
    expect(service.track).toHaveBeenCalledWith({
      name: 'Application Opened',
      properties: { from_background: false },
    });
    expect(service.flush).toHaveBeenCalledTimes(1);
  });

  it('sends when the app goes to the background', () => {
    const { service, fire } = start();
    fire('inactive');
    expect(service.flush).toHaveBeenCalledTimes(1);
    fire('background');
    expect(service.flush).toHaveBeenCalledTimes(2);
  });

  it('records an open when the app comes back from the background, once', () => {
    const { service, fire } = start();
    fire('active');
    expect(service.track).toHaveBeenCalledTimes(1);
    fire('background');
    fire('active');
    fire('active');
    expect(service.track).toHaveBeenCalledTimes(2);
    expect(service.track).toHaveBeenLastCalledWith({
      name: 'Application Opened',
      properties: { from_background: true },
    });
  });

  it('does not count a pass through inactive (a system sheet) as an open', () => {
    const { service, fire } = start();
    fire('inactive');
    fire('active');
    expect(service.track).toHaveBeenCalledTimes(1);
  });

  it('returns a function that removes the listener', () => {
    const { stop, remove } = start();
    stop();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('createScreenTracker', () => {
  const state = (name: string) => ({ index: 0, routes: [{ name, params: { mowId: 'm-1' } }] });

  it('records the focused route name, without params', () => {
    const service = fakeService();
    const track = createScreenTracker(service);
    track(state('MowDetail'));
    expect(service.track).toHaveBeenCalledWith({
      name: '$screen',
      properties: { $screen_name: 'MowDetail' },
    });
  });

  it('records a screen once while it stays focused', () => {
    const service = fakeService();
    const track = createScreenTracker(service);
    track(state('Home'));
    track(state('Home'));
    track(state('Log'));
    track(state('Home'));
    expect(service.track.mock.calls.map(([e]) => e.properties)).toEqual([
      { $screen_name: 'Home' },
      { $screen_name: 'Log' },
      { $screen_name: 'Home' },
    ]);
  });

  it('ignores a state with no route', () => {
    const service = fakeService();
    createScreenTracker(service)(undefined);
    expect(service.track).not.toHaveBeenCalled();
  });
});

describe('the usage data switch at launch (D-107)', () => {
  beforeEach(() => resetStartedForTests());
  function listenSpy() {
    const spy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((() => ({ remove: jest.fn() })) as never);
    spy.mockClear(); // earlier tests' calls stay on the preset's mock
    return spy;
  }

  it('saved off in a release build: no launch event, no flush, no listener', async () => {
    const service = fakeService();
    const listen = listenSpy();
    await initAnalytics(service, true, () => Promise.resolve(false));
    expect(service.track).not.toHaveBeenCalled();
    expect(service.flush).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
  });

  it('saved on in a release build: starts once', async () => {
    const service = fakeService();
    const listen = listenSpy();
    await initAnalytics(service, true, () => Promise.resolve(true));
    await initAnalytics(service, true, () => Promise.resolve(true));
    expect(service.track).toHaveBeenCalledTimes(1);
    expect(listen).toHaveBeenCalledTimes(1);
  });

  it('turned on in a launch that started off: hooks installed, no event marks it', async () => {
    const service = fakeService();
    const listen = listenSpy();
    await initAnalytics(service, true, () => Promise.resolve(false));
    await applyConsent(true, service, true);
    expect(service.setConsent).toHaveBeenCalledWith(true);
    expect(listen).toHaveBeenCalledTimes(1);
    expect(service.track).not.toHaveBeenCalled();
    // Turning it off and on again does not install a second set.
    await applyConsent(false, service, true);
    await applyConsent(true, service, true);
    expect(listen).toHaveBeenCalledTimes(1);
  });
});
