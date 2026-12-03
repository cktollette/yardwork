import type { AnalyticsService } from './AnalyticsService';

/**
 * Crash reporting hooks: uncaught JS errors and unhandled promise rejections.
 *
 * JS only. A crash inside native code (Mapbox, HealthKit) never reaches these
 * handlers and is not reported; Apple's own crash logs in App Store Connect
 * cover those.
 *
 * A fatal error is about to take the app down, so the report is written to
 * disk before React Native's own handler runs, and a send is attempted if one
 * is not already in flight (a crash during the launch send waits for the next
 * launch). That handler is held back for at most FATAL_HOLD_MS, then always
 * called exactly once: this code never swallows a crash.
 */
export const FATAL_HOLD_MS = 1500;

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;

interface ErrorUtilsLike {
  getGlobalHandler?: () => GlobalHandler | undefined;
  setGlobalHandler?: (handler: GlobalHandler) => void;
}

interface HermesInternalLike {
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, rejection: unknown) => void;
    onHandled: (id: number) => void;
  }) => void;
}

interface Globals {
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesInternalLike;
}

/**
 * Install both hooks. Call once, in a release build only: in development React
 * Native installs its own rejection tracker (the yellow-box warnings), which
 * this would replace.
 */
export function installErrorHandlers(
  service: AnalyticsService,
  globals: Globals = globalThis as unknown as Globals,
): void {
  const errorUtils = globals.ErrorUtils;
  if (errorUtils?.setGlobalHandler) {
    const previous = errorUtils.getGlobalHandler?.();
    errorUtils.setGlobalHandler((error, isFatal) => {
      const fatal = isFatal === true;
      if (!fatal) {
        void service.captureException(error, { fatal: false, mechanism: 'global_handler' });
        previous?.(error, isFatal);
        return;
      }
      let handedOn = false;
      const handOn = () => {
        if (handedOn) return;
        handedOn = true;
        clearTimeout(hold);
        previous?.(error, isFatal);
      };
      const hold = setTimeout(handOn, FATAL_HOLD_MS);
      service
        .captureException(error, { fatal: true, mechanism: 'global_handler' })
        .then(() => service.flush())
        .then(handOn, handOn);
    });
  }

  globals.HermesInternal?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_id, rejection) => {
      void service.captureException(rejection, {
        fatal: false,
        mechanism: 'unhandled_rejection',
      });
    },
    onHandled: () => {},
  });
}
