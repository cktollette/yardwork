import type { AnalyticsService } from './AnalyticsService';
import { FATAL_HOLD_MS, installErrorHandlers } from './errorHandlers';

function fakeService(overrides: Partial<AnalyticsService> = {}): jest.Mocked<AnalyticsService> {
  return {
    track: jest.fn(),
    captureException: jest.fn().mockResolvedValue(undefined),
    flush: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  } as jest.Mocked<AnalyticsService>;
}

function fakeErrorUtils(previous?: jest.Mock) {
  let handler: ((error: unknown, isFatal?: boolean) => void) | undefined = previous;
  return {
    getGlobalHandler: () => handler,
    setGlobalHandler: (h: (error: unknown, isFatal?: boolean) => void) => {
      handler = h;
    },
    fire: (error: unknown, isFatal?: boolean) => handler?.(error, isFatal),
  };
}

const flushMicrotasks = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('installErrorHandlers: global handler', () => {
  it('reports a non-fatal error and hands it on at once', () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    const service = fakeService();
    installErrorHandlers(service, { ErrorUtils: errorUtils });

    const error = new Error('soft');
    errorUtils.fire(error, false);

    expect(service.captureException).toHaveBeenCalledWith(error, {
      fatal: false,
      mechanism: 'global_handler',
    });
    expect(previous).toHaveBeenCalledWith(error, false);
    expect(service.flush).not.toHaveBeenCalled();
  });

  it('writes and sends a fatal report before handing the crash on', async () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    const order: string[] = [];
    const service = fakeService({
      captureException: jest.fn(async () => {
        order.push('capture');
      }),
      flush: jest.fn(async () => {
        order.push('flush');
      }),
    });
    previous.mockImplementation(() => order.push('previous'));
    installErrorHandlers(service, { ErrorUtils: errorUtils });

    const error = new Error('hard');
    errorUtils.fire(error, true);
    expect(previous).not.toHaveBeenCalled();
    await flushMicrotasks();

    expect(order).toEqual(['capture', 'flush', 'previous']);
    expect(previous).toHaveBeenCalledWith(error, true);
    expect(service.captureException).toHaveBeenCalledWith(error, {
      fatal: true,
      mechanism: 'global_handler',
    });
  });

  it('hands a fatal crash on after the hold when the send hangs, exactly once', async () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    let finishFlush: () => void = () => {};
    const service = fakeService({
      flush: jest.fn(() => new Promise<void>((resolve) => (finishFlush = resolve))),
    });
    installErrorHandlers(service, { ErrorUtils: errorUtils });

    errorUtils.fire(new Error('hard'), true);
    await flushMicrotasks();
    expect(previous).not.toHaveBeenCalled();

    jest.advanceTimersByTime(FATAL_HOLD_MS);
    expect(previous).toHaveBeenCalledTimes(1);

    finishFlush();
    await flushMicrotasks();
    expect(previous).toHaveBeenCalledTimes(1);
  });

  it('still hands a fatal crash on when reporting rejects', async () => {
    const previous = jest.fn();
    const errorUtils = fakeErrorUtils(previous);
    const service = fakeService({
      captureException: jest.fn().mockRejectedValue(new Error('reporter broke')),
    });
    installErrorHandlers(service, { ErrorUtils: errorUtils });

    errorUtils.fire(new Error('hard'), true);
    await flushMicrotasks();
    expect(previous).toHaveBeenCalledTimes(1);
  });

  it('works when there was no previous handler', async () => {
    const errorUtils = fakeErrorUtils();
    const service = fakeService();
    installErrorHandlers(service, { ErrorUtils: errorUtils });
    expect(() => errorUtils.fire(new Error('soft'), false)).not.toThrow();
    errorUtils.fire(new Error('hard'), true);
    await flushMicrotasks();
    expect(service.captureException).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the platform has no ErrorUtils or Hermes tracker', () => {
    expect(() => installErrorHandlers(fakeService(), {})).not.toThrow();
  });
});

describe('installErrorHandlers: unhandled rejections', () => {
  it('reports an unhandled rejection as a non-fatal error', () => {
    const enable = jest.fn();
    const service = fakeService();
    installErrorHandlers(service, { HermesInternal: { enablePromiseRejectionTracker: enable } });

    const options = enable.mock.calls[0][0];
    expect(options.allRejections).toBe(true);
    const error = new Error('rejected');
    options.onUnhandled(7, error);
    expect(service.captureException).toHaveBeenCalledWith(error, {
      fatal: false,
      mechanism: 'unhandled_rejection',
    });
    expect(() => options.onHandled(7)).not.toThrow();
  });
});
