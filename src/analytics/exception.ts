import type { ExceptionContext } from './AnalyticsService';

/**
 * Turns a thrown value into a crash report that carries the error and the
 * place in our code where it happened, and nothing the user logged. Pure.
 *
 * The privacy policy promises crash reports do not include logged content:
 * no notes text, no file paths with photo names, no coordinates in error
 * messages. Error messages are the risk (code interpolates values into them),
 * so the message is scrubbed here before anything is queued. The report is
 * built ONLY from the error's name, its scrubbed message, and parsed stack
 * frames. The raw `stack` string is never sent, because its first lines repeat
 * the unscrubbed message.
 */

const MAX_MESSAGE_LENGTH = 200;
const MAX_FRAMES = 50;

const TYPE_NAME = /^[A-Za-z_$][A-Za-z0-9_$]{0,60}$/;
/** A quoted token is kept only when it reads as a code identifier (`'hocInches'`). */
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]{0,39}$/;
const FUNCTION_NAME = /^[A-Za-z0-9_$.<>[\] ]{1,100}$/;
const FILE_NAME = /^[A-Za-z0-9_.-]{1,80}$/;

/**
 * Scrub an error message:
 * - URLs and file paths become `[url]` / `[path]` (photo file names, the app
 *   container path).
 * - Quoted text becomes `[redacted]` unless it is a single code identifier,
 *   so `Cannot read property 'hocInches' of undefined` survives and a quoted
 *   note does not.
 * - Every number becomes `#` (coordinates, timestamps, ids, heights).
 * - One line, at most 200 characters.
 */
export function scrubMessage(message: unknown): string {
  if (typeof message !== 'string') return '';
  let out = message.replace(/\s+/g, ' ').trim();
  out = out.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s'"`)]*/gi, '[url]');
  out = out.replace(/[^\s'"`()]*\/[^\s'"`()]*/g, '[path]');
  out = out.replace(/"([^"]*)"|'([^']*)'|`([^`]*)`/g, (match, a, b, c) => {
    const inner: string = a ?? b ?? c ?? '';
    return IDENTIFIER.test(inner) || inner === '[url]' || inner === '[path]'
      ? match
      : '[redacted]';
  });
  out = out.replace(/\d+(?:[.,:]\d+)*/g, '#');
  return out.length > MAX_MESSAGE_LENGTH ? `${out.slice(0, MAX_MESSAGE_LENGTH)}...` : out;
}

export interface StackFrame {
  platform: 'hermes';
  filename: string;
  function: string;
  in_app: boolean;
  lineno?: number;
  colno?: number;
}

/** The bundle file name without its directory (the path holds the install's container id). */
function baseName(file: string): string {
  const noQuery = file.split('?')[0];
  const base = noQuery.slice(noQuery.lastIndexOf('/') + 1);
  return FILE_NAME.test(base) ? base : '?';
}

/**
 * Parse a Hermes / V8 style stack (`    at fn (address at main.jsbundle:1:2345)`)
 * into frames, oldest call first (the order PostHog expects). Only lines that
 * are frames are read, so the message lines at the top of `stack` are skipped.
 * `(native)` frames carry no position and are dropped.
 */
export function parseStack(stack: unknown): StackFrame[] {
  if (typeof stack !== 'string') return [];
  const frames: StackFrame[] = [];
  for (const line of stack.split('\n')) {
    const m = /^\s*at (?:(.*?) \()?(?:address at )?([^()]*?):(\d+):(\d+)\)?\s*$/.exec(line);
    if (!m) continue;
    const fn = (m[1] ?? '').trim();
    frames.push({
      platform: 'hermes',
      filename: baseName(m[2]),
      function: FUNCTION_NAME.test(fn) ? fn : '?',
      in_app: true,
      lineno: Number(m[3]),
      colno: Number(m[4]),
    });
    if (frames.length >= MAX_FRAMES) break;
  }
  return frames.reverse();
}

export interface ExceptionProperties {
  $exception_level: 'fatal' | 'error';
  $exception_list: Array<{
    type: string;
    value: string;
    mechanism: { handled: boolean; synthetic: boolean; type: string };
    stacktrace?: { type: 'raw'; frames: StackFrame[] };
  }>;
}

/**
 * The `$exception` properties for a thrown value. A thrown non-Error (a string,
 * an object) contributes only its JS type: its content could be anything.
 */
export function buildExceptionProperties(
  error: unknown,
  context: ExceptionContext,
): ExceptionProperties {
  const isErrorLike = typeof error === 'object' && error !== null;
  const e = (isErrorLike ? error : {}) as { name?: unknown; message?: unknown; stack?: unknown };
  const type = typeof e.name === 'string' && TYPE_NAME.test(e.name) ? e.name : 'Error';
  const value =
    isErrorLike && typeof e.message === 'string'
      ? scrubMessage(e.message)
      : `Non-Error value thrown (${error === null ? 'null' : typeof error})`;
  const frames = parseStack(e.stack);
  return {
    $exception_level: context.fatal ? 'fatal' : 'error',
    $exception_list: [
      {
        type,
        value,
        mechanism: { handled: false, synthetic: false, type: context.mechanism },
        ...(frames.length > 0 ? { stacktrace: { type: 'raw' as const, frames } } : {}),
      },
    ],
  };
}
