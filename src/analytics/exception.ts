import type { ExceptionContext } from './AnalyticsService';

/**
 * Turns a thrown value into a crash report that carries the error and the
 * place in our code where it happened, and nothing the user logged. Pure.
 *
 * The privacy policy promises crash reports do not include logged content:
 * no notes text, no file paths with photo names, no coordinates in error
 * messages. Error messages are the risk (code interpolates values into them),
 * so the message is handled here before anything is queued: withheld for app
 * and library errors, scrubbed by an allowlist for engine errors. The report
 * is built ONLY from a known error type, that message, and parsed stack
 * frames. The raw `stack` string is never sent, because its first lines repeat
 * the unscrubbed message.
 */

const MAX_MESSAGE_LENGTH = 200;
const MAX_FRAMES = 50;

/** The standard error types. Any other name is reported as `Error`. */
const KNOWN_TYPES = new Set([
  'Error',
  'TypeError',
  'ReferenceError',
  'RangeError',
  'SyntaxError',
  'EvalError',
  'URIError',
  'AggregateError',
]);

/**
 * Types whose messages the JS engine writes about code (`undefined is not a
 * function`, `Cannot read property 'x' of undefined`). Only these have their
 * message sent, after scrubbing. A plain `Error` is thrown by app or library
 * code and can interpolate anything (a record id, a file name, a value), so
 * its message is withheld entirely: the type and the stack say where it broke.
 *
 * RULE FOR APP CODE: never throw one of these four types with interpolated
 * text (`new TypeError(`bad note ${note}`)`). Throw a plain `Error`. The gate
 * trusts the type name, and plain words in an engine message are sent.
 */
const ENGINE_TYPES = new Set(['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError']);

export const MESSAGE_WITHHELD = '[message withheld]';

/** A quoted code identifier standing alone as a token, e.g. `'hocInches'`. */
const QUOTED_IDENTIFIER = /^(['"`])[A-Za-z_$][A-Za-z0-9_$]{0,39}\1[.,;:)]?$/;
/** Any quote character, straight or typographic. */
const ANY_QUOTE = /['"`\u2018\u2019\u201A\u201B\u201C\u201D\u201E\u201F\u00AB\u00BB\u2039\u203A]/;
/** A plain word with optional trailing punctuation. Nothing else passes as-is. */
const PLAIN_WORD = /^[(]?[A-Za-z]+[.,;:)]?$/;

/**
 * Scrub an engine error message, token by token. It is an allowlist: a token
 * is kept only when it is a plain ASCII word or a quoted code identifier.
 * - The message is cut at the first quote character that is not part of a
 *   quoted identifier, so quoted text of any style (and whatever follows an
 *   unbalanced quote) never survives.
 * - A token with a digit in it becomes `#` (coordinates, ids, timestamps).
 * - Any other token (a path, a URL, a file name, an email, non-ASCII text)
 *   becomes `[redacted]`.
 * - One line, at most 200 characters.
 */
export function scrubMessage(message: unknown): string {
  if (typeof message !== 'string') return '';
  const out: string[] = [];
  for (const token of message.split(/\s+/)) {
    if (token === '') continue;
    if (QUOTED_IDENTIFIER.test(token)) {
      out.push(token);
      continue;
    }
    if (ANY_QUOTE.test(token)) {
      out.push('[redacted]');
      break;
    }
    if (PLAIN_WORD.test(token)) out.push(token);
    else if (/^[-+(]?[0-9][0-9.,:]*[.,;:)]?$/.test(token)) out.push('#');
    else out.push('[redacted]');
  }
  const joined = out.join(' ');
  return joined.length > MAX_MESSAGE_LENGTH
    ? `${joined.slice(0, MAX_MESSAGE_LENGTH)}...`
    : joined;
}

export interface StackFrame {
  platform: 'hermes';
  filename: string;
  function: string;
  in_app: boolean;
  lineno?: number;
  colno?: number;
  /** The build's source map id for this frame's bundle (see `chunkIdsByFile`). */
  chunk_id?: string;
}

/** A JS bundle file. A frame whose file is anything else is not one of ours. */
const BUNDLE_FILE = /^[A-Za-z0-9_.-]{1,60}\.(?:jsbundle|bundle)$/;
/** A code name: no spaces (bar a leading `async ` or `new `), so never a sentence. */
const FUNCTION_NAME = /^(?:async |new )?[A-Za-z_$][A-Za-z0-9_$.<>[\]]{0,79}$/;

/** The bundle file name without its directory (the path holds the install's container id). */
function baseName(file: string): string | null {
  const noQuery = file.split('?')[0];
  const base = noQuery.slice(noQuery.lastIndexOf('/') + 1);
  return BUNDLE_FILE.test(base) ? base : null;
}

/**
 * The part of `stack` after its header. A stack starts by repeating the
 * error's message, which is unscrubbed and may span lines, so the header is
 * removed by locating the message itself. If the message cannot be found the
 * whole stack is discarded: a line of message text must never be read as a
 * frame.
 */
function framesText(stack: string, message: unknown): string | null {
  if (typeof message !== 'string' || message === '') {
    // No message to locate: the header is then the first line alone.
    const firstBreak = stack.indexOf('\n');
    return firstBreak === -1 ? '' : stack.slice(firstBreak + 1);
  }
  const at = stack.indexOf(message);
  return at === -1 ? null : stack.slice(at + message.length);
}

/**
 * Parse a Hermes / V8 style stack (`    at fn (address at main.jsbundle:1:2345)`)
 * into frames, oldest call first (the order PostHog expects). Pass the error's
 * message so the header can be removed first. A frame is kept only when its
 * file is a JS bundle; its function is `?` unless it is a plain code name.
 * `(native)` frames carry no position and are dropped. Frame lines must have
 * the engine's four-space indent, and the first line is always header.
 */
export function parseStack(stack: unknown, message?: unknown): StackFrame[] {
  if (typeof stack !== 'string') return [];
  const text = framesText(stack, message);
  if (text === null) return [];
  const frames: StackFrame[] = [];
  for (const line of text.split('\n')) {
    const m = /^ {4}at (?:(.*?) \()?(?:address at )?([^()]*?):(\d+):(\d+)\)?\s*$/.exec(line);
    if (!m) continue;
    const filename = baseName(m[2]);
    if (filename === null) continue;
    const fn = (m[1] ?? '').trim();
    frames.push({
      platform: 'hermes',
      filename,
      function: FUNCTION_NAME.test(fn) ? fn : '?',
      in_app: true,
      lineno: Number(m[3]),
      colno: Number(m[4]),
    });
    if (frames.length >= MAX_FRAMES) break;
  }
  return frames.reverse();
}

/** A chunk id as the bundler writes it: a UUID. Anything else is not sent. */
const CHUNK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ChunkIdGlobals = { _posthogChunkIds?: unknown; _debugIds?: unknown };

/**
 * Bundle file name to source map id, read from the ids the build put in the
 * bundle. PostHog matches a frame to the source map uploaded at build time by
 * its `chunk_id`, never by file name, so without it the frames stay minified.
 *
 * The PostHog Metro serializer (metro.config.js) prepends a snippet that runs
 * `globalThis._posthogChunkIds[new Error().stack] = '<id>'` when the bundle
 * loads; Expo's own debug ids land in `_debugIds` the same way. The key is a
 * stack taken inside the bundle, so its innermost frame names the bundle file.
 * This is how the PostHog SDK resolves them (@posthog/core chunk-ids.ts); the
 * app keeps its own client (D-097) and repeats it here. PostHog's ids win over
 * Expo's for the same file, as in the SDK. Never throws: a malformed map just
 * means no ids. A dev bundle has neither global, so it returns {}.
 */
export function chunkIdsByFile(
  globals: ChunkIdGlobals = globalThis as ChunkIdGlobals,
): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const source of [globals._debugIds, globals._posthogChunkIds]) {
      if (typeof source !== 'object' || source === null) continue;
      for (const [stack, id] of Object.entries(source as Record<string, unknown>)) {
        if (typeof id !== 'string' || !CHUNK_ID.test(id)) continue;
        const frames = parseStack(stack);
        const innermost = frames[frames.length - 1];
        if (innermost) out[innermost.filename] = id.toLowerCase();
      }
    }
  } catch {
    // A getter or proxy that throws must not cost the crash report.
  }
  return out;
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

const MECHANISMS = new Set(['global_handler', 'unhandled_rejection']);

/**
 * The `$exception` properties for a thrown value.
 * - `type` is one of the standard error types, else `Error`.
 * - `value` is the scrubbed message for an engine error, a fixed placeholder
 *   for any other Error, and only the JS type for a thrown non-Error (a
 *   string, a plain object): their content could be anything.
 */
export function buildExceptionProperties(
  error: unknown,
  context: ExceptionContext,
): ExceptionProperties {
  const isError = error instanceof Error;
  const e = (isError ? error : {}) as { name?: unknown; message?: unknown; stack?: unknown };
  const type = typeof e.name === 'string' && KNOWN_TYPES.has(e.name) ? e.name : 'Error';
  let value: string;
  if (!isError) value = `Non-Error value thrown (${error === null ? 'null' : typeof error})`;
  else if (ENGINE_TYPES.has(type)) value = scrubMessage(e.message);
  else value = MESSAGE_WITHHELD;
  const parsed = isError ? parseStack(e.stack, e.message) : [];
  const chunkIds = parsed.length > 0 ? chunkIdsByFile() : {};
  const frames = parsed.map((frame) =>
    chunkIds[frame.filename] ? { ...frame, chunk_id: chunkIds[frame.filename] } : frame,
  );
  return {
    $exception_level: context.fatal ? 'fatal' : 'error',
    $exception_list: [
      {
        type,
        value,
        mechanism: {
          handled: false,
          synthetic: false,
          type: MECHANISMS.has(context.mechanism) ? context.mechanism : 'unknown',
        },
        ...(frames.length > 0 ? { stacktrace: { type: 'raw' as const, frames } } : {}),
      },
    ],
  };
}
