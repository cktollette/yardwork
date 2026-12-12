import {
  buildExceptionProperties,
  chunkIdsByFile,
  MESSAGE_WITHHELD,
  parseStack,
  scrubMessage,
} from './exception';

describe('scrubMessage', () => {
  it('keeps a plain engine message with an identifier in quotes', () => {
    expect(scrubMessage("Cannot read property 'hocInches' of undefined")).toBe(
      "Cannot read property 'hocInches' of undefined",
    );
    expect(scrubMessage('undefined is not a function')).toBe('undefined is not a function');
  });

  it('cuts the message at quoted text that is not a single identifier', () => {
    expect(scrubMessage('Unexpected value "scalped the back corner" in notes')).toBe(
      'Unexpected value [redacted]',
    );
    expect(scrubMessage("bad city 'Fort Worth' here")).toBe('bad city [redacted]');
    expect(scrubMessage('template `a b` rest')).toBe('template [redacted]');
  });

  it('is not fooled by an apostrophe before quoted text', () => {
    const out = scrubMessage("Don't parse 'my secret' note");
    expect(out).toBe('[redacted]');
    expect(out).not.toContain('secret');
  });

  it.each([
    ['curly double', 'Note \u201CReel low, scalped\u201D invalid'],
    ['curly single', 'The file \u2018before.jpg\u2019 couldn\u2019t be opened'],
    ['guillemets', 'Note \u00ABReel low\u00BB invalid'],
  ])('cuts at %s quotes', (_label, message) => {
    const out = scrubMessage(message);
    expect(out).not.toMatch(/Reel|scalped|before|opened|invalid/);
    expect(out.endsWith('[redacted]')).toBe(true);
  });

  it('redacts URLs, paths, and bare file names', () => {
    const out = scrubMessage(
      'Could not copy file:///var/mobile/Documents/photos/before-lk3j2.jpg to photos/after-99.jpg or before-backyard-oak.jpg',
    );
    expect(out).toBe('Could not copy [redacted] to [redacted] or [redacted]');
    expect(scrubMessage('open C:\\Users\\kent\\pic.jpg')).toBe('open [redacted]');
    expect(scrubMessage('open file:before.jpg')).toBe('open [redacted]');
  });

  it('redacts an email address', () => {
    expect(scrubMessage('user kent@example.com missing')).toBe('user [redacted] missing');
  });

  it('replaces numbers and redacts ids that mix letters and digits', () => {
    expect(scrubMessage('No weather for 32.7767, -96.7970 (mow 1733200000000)')).toBe(
      'No weather for # # (mow #',
    );
    const out = scrubMessage('No mow with id mk3j9x2a-4f8zq1xy');
    expect(out).toBe('No mow with id [redacted]');
  });

  it('redacts non-ASCII tokens, including non-ASCII digits', () => {
    const out = scrubMessage('lat \u0663\u0662.\u0667\u0667 lon \uFF19\uFF16 caf\u00E9');
    expect(out).toBe('lat [redacted] lon [redacted] [redacted]');
  });

  it('flattens to one line and truncates', () => {
    expect(scrubMessage('line one\n  line two')).toBe('line one line two');
    const long = scrubMessage(Array.from({ length: 200 }, () => 'word').join(' '));
    expect(long.length).toBe(203);
    expect(long.endsWith('...')).toBe(true);
  });

  it('reads a non-string as empty', () => {
    expect(scrubMessage(undefined)).toBe('');
    expect(scrubMessage({ secret: 1 })).toBe('');
  });
});

describe('parseStack', () => {
  const message = 'Cannot read property of "my note text"';
  const hermesRelease = [
    `TypeError: ${message}`,
    '    at saveMow (address at /var/containers/Bundle/Application/9F1C-UUID/Klippa.app/main.jsbundle:1:234567)',
    '    at anonymous (address at /var/containers/Bundle/Application/9F1C-UUID/Klippa.app/main.jsbundle:1:1200)',
    '    at apply (native)',
    '    at flushedQueue (address at /var/containers/Bundle/Application/9F1C-UUID/Klippa.app/main.jsbundle:1:99)',
  ].join('\n');

  it('parses Hermes release frames, oldest call first', () => {
    const frames = parseStack(hermesRelease, message);
    expect(frames.map((f) => f.function)).toEqual(['flushedQueue', 'anonymous', 'saveMow']);
    expect(frames[2]).toEqual({
      platform: 'hermes',
      filename: 'main.jsbundle',
      function: 'saveMow',
      in_app: true,
      lineno: 1,
      colno: 234567,
    });
  });

  it('keeps only the bundle file name: no container path, no message line', () => {
    const json = JSON.stringify(parseStack(hermesRelease, message));
    expect(json).not.toContain('9F1C-UUID');
    expect(json).not.toContain('/var/');
    expect(json).not.toContain('my note text');
  });

  it('never reads a line of a multi-line message as a frame', () => {
    const note = 'multi\n    at My private note text (main.jsbundle:1:2)\n    at Hendersons (main.jsbundle:3:4)';
    const stack = `Error: ${note}\n    at save (main.jsbundle:1:10)`;
    const frames = parseStack(stack, note);
    expect(frames.map((f) => f.function)).toEqual(['save']);
  });

  it('discards the whole stack when the message cannot be located in it', () => {
    const stack = 'Error: something else\n    at Hendersons (main.jsbundle:1:2)';
    expect(parseStack(stack, 'the real message')).toEqual([]);
  });

  it('drops a frame whose file is not a JS bundle', () => {
    const stack = [
      'Error',
      '    at f (32.7767:96:7970)',
      '    at 32.7767:96:7970',
      '    at Kent (IMG_4032.HEIC:1:2)',
      '    at g (file:///docs/photos/before-1.jpg?x=1:3:4)',
      '    at ok (main.jsbundle:5:6)',
    ].join('\n');
    const frames = parseStack(stack);
    expect(frames).toHaveLength(1);
    expect(frames[0].function).toBe('ok');
    expect(JSON.stringify(frames)).not.toMatch(/32\.7767|IMG_4032|before-1/);
  });

  it('replaces a function name that is not a plain code name', () => {
    const fn = (line: string) => parseStack(`Error\n${line}`)[0].function;
    expect(fn('    at Kent Smith 123 Main St (main.jsbundle:1:2)')).toBe('?');
    expect(fn("    at it's \"weird\" (main.jsbundle:1:5)")).toBe('?');
    expect(fn('    at async loadMows (main.jsbundle:1:5)')).toBe('async loadMows');
    expect(fn('    at Object.saveMow (main.jsbundle:1:5)')).toBe('Object.saveMow');
  });

  it('parses a dev-server frame and strips the query string', () => {
    const frames = parseStack(
      'Error\n    at render (http://localhost:8081/index.bundle?platform=ios&dev=true:120:45)',
    );
    expect(frames).toEqual([
      {
        platform: 'hermes',
        filename: 'index.bundle',
        function: 'render',
        in_app: true,
        lineno: 120,
        colno: 45,
      },
    ]);
  });

  it('parses a frame with no function name', () => {
    expect(parseStack('Error\n    at main.jsbundle:1:5')[0]).toMatchObject({
      function: '?',
      filename: 'main.jsbundle',
      lineno: 1,
      colno: 5,
    });
  });

  it('caps the number of frames, keeping the newest', () => {
    const stack = ['Error', ...Array.from({ length: 80 }, (_, i) => `    at f${i} (main.jsbundle:1:${i})`)].join('\n');
    const frames = parseStack(stack);
    expect(frames).toHaveLength(50);
    expect(frames[frames.length - 1].function).toBe('f0');
  });

  it('treats the first line as header when there is no message to locate', () => {
    expect(parseStack('    at Hendersons (main.jsbundle:1:2)', '')).toEqual([]);
    const stack = 'Error: x\n    at Hendersons (yard.js:32:7767)\n    at save (main.jsbundle:1:2)';
    expect(parseStack(stack, 5).map((f) => f.function)).toEqual(['save']);
  });

  it('ignores a frame-like line without the four-space indent', () => {
    expect(parseStack('Error\nat Hendersons (main.jsbundle:1:2)')).toEqual([]);
  });

  it('reads a missing or non-string stack as no frames', () => {
    expect(parseStack(undefined)).toEqual([]);
    expect(parseStack(42)).toEqual([]);
    expect(parseStack('just a message')).toEqual([]);
  });
});

describe('buildExceptionProperties', () => {
  const ctx = { fatal: false, mechanism: 'global_handler' } as const;
  const first = (error: unknown) => buildExceptionProperties(error, ctx).$exception_list[0];

  it('builds a fatal report from an engine error', () => {
    const error = new TypeError("Cannot read property 'id' of undefined");
    error.stack = `TypeError: Cannot read property 'id' of undefined\n    at load (main.jsbundle:1:10)`;
    expect(buildExceptionProperties(error, { fatal: true, mechanism: 'global_handler' })).toEqual({
      $exception_level: 'fatal',
      $exception_list: [
        {
          type: 'TypeError',
          value: "Cannot read property 'id' of undefined",
          mechanism: { handled: false, synthetic: false, type: 'global_handler' },
          stacktrace: {
            type: 'raw',
            frames: [
              {
                platform: 'hermes',
                filename: 'main.jsbundle',
                function: 'load',
                in_app: true,
                lineno: 1,
                colno: 10,
              },
            ],
          },
        },
      ],
    });
  });

  it.each([
    'Invalid note: Reel low scalped the back corner by the Hendersons fence',
    'Geocode failed for Plano Texas',
    'Zone name: Back Yard By Pool',
    'No mow with id mk3j9x2a-4f8zq1xy',
    'Could not read before-backyard-oak.jpg',
  ])('withholds the whole message of a plain Error (%s)', (message) => {
    const error = new Error(message);
    error.stack = `Error: ${message}\n    at save (main.jsbundle:1:10)`;
    const entry = first(error);
    expect(entry.value).toBe(MESSAGE_WITHHELD);
    expect(entry.stacktrace?.frames).toHaveLength(1);
    const json = JSON.stringify(entry);
    for (const word of ['Hendersons', 'Plano', 'Pool', 'mk3j', 'oak']) {
      expect(json).not.toContain(word);
    }
  });

  it('never carries logged content from an engine message or the stack', () => {
    const note = 'PGR at 0.25 oz per 1000, lawn at 32.7767 -96.7970';
    const message = `Failed to save "${note}" to file:///docs/photos/after-77.jpg`;
    const error = new TypeError(message);
    error.stack = `TypeError: ${message}\n    at save (main.jsbundle:1:10)`;
    const json = JSON.stringify(
      buildExceptionProperties(error, { fatal: false, mechanism: 'unhandled_rejection' }),
    );
    expect(json).not.toContain('PGR');
    expect(json).not.toContain('32.7767');
    expect(json).not.toContain('after-77');
    expect(json).toContain('"$exception_level":"error"');
    expect(json).toContain('unhandled_rejection');
  });

  it('reports only the JS type of a thrown non-Error, even one shaped like an error', () => {
    expect(first('my private note')).toEqual({
      type: 'Error',
      value: 'Non-Error value thrown (string)',
      mechanism: { handled: false, synthetic: false, type: 'global_handler' },
    });
    expect(first(undefined).value).toBe('Non-Error value thrown (undefined)');
    expect(first(null).value).toBe('Non-Error value thrown (null)');
    const shaped = first({
      name: 'TypeError',
      message: 'note: hi there neighbor',
      stack: 'x\n    at Neighbor (main.jsbundle:1:2)',
    });
    expect(shaped).toEqual({
      type: 'Error',
      value: 'Non-Error value thrown (object)',
      mechanism: { handled: false, synthetic: false, type: 'global_handler' },
    });
  });

  it('reports an unknown error name as Error and withholds its message', () => {
    const error = new Error('x y z');
    error.name = 'ScalpedTheBackCorner';
    const entry = first(error);
    expect(entry.type).toBe('Error');
    expect(entry.value).toBe(MESSAGE_WITHHELD);
  });

  it('does not pass an unknown mechanism through', () => {
    const entry = buildExceptionProperties(new Error('x'), {
      fatal: false,
      mechanism: 'Reel low note' as never,
    }).$exception_list[0];
    expect(entry.mechanism.type).toBe('unknown');
  });
});

describe('chunk ids', () => {
  const ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  const OTHER = 'ffffffff-0000-4000-8000-000000000000';
  // What the bundle snippet records: `new Error().stack` taken inside the bundle.
  const snippetStack =
    'Error\n    at anonymous (address at /var/containers/Bundle/Application/9F1C/Klippa.app/main.jsbundle:1:52)\n    at global (address at /var/containers/Bundle/Application/9F1C/Klippa.app/main.jsbundle:1:9)';
  const g = globalThis as { _posthogChunkIds?: unknown; _debugIds?: unknown };

  afterEach(() => {
    delete g._posthogChunkIds;
    delete g._debugIds;
  });

  it('maps the bundle file to the id the build wrote', () => {
    expect(chunkIdsByFile({ _posthogChunkIds: { [snippetStack]: ID } })).toEqual({
      'main.jsbundle': ID,
    });
  });

  it('reads Expo debug ids too, and lets PostHog ids win for the same file', () => {
    expect(chunkIdsByFile({ _debugIds: { [snippetStack]: OTHER } })).toEqual({
      'main.jsbundle': OTHER,
    });
    expect(
      chunkIdsByFile({ _debugIds: { [snippetStack]: OTHER }, _posthogChunkIds: { [snippetStack]: ID } }),
    ).toEqual({ 'main.jsbundle': ID });
  });

  it('returns nothing in a dev bundle and ignores malformed maps and ids', () => {
    expect(chunkIdsByFile({})).toEqual({});
    expect(chunkIdsByFile({ _posthogChunkIds: 'nope', _debugIds: null })).toEqual({});
    expect(
      chunkIdsByFile({
        _posthogChunkIds: {
          [snippetStack]: 'Reel low note near the Hendersons fence',
          'Error\n    at x (address at /tmp/photo.jpg:1:2)': ID,
          'not a stack': ID,
        },
      }),
    ).toEqual({});
  });

  it('never throws, even when reading the map does', () => {
    const hostile = {};
    Object.defineProperty(hostile, 'boom', {
      enumerable: true,
      get() {
        throw new Error('getter');
      },
    });
    expect(chunkIdsByFile({ _posthogChunkIds: hostile })).toEqual({});
  });

  it('puts the chunk id on every frame from that bundle in a crash report', () => {
    g._posthogChunkIds = { [snippetStack]: ID };
    const error = new TypeError('x is not a function');
    error.stack = [
      'TypeError: x is not a function',
      '    at save (address at /var/containers/Bundle/Application/9F1C/Klippa.app/main.jsbundle:1:10)',
      '    at run (address at /var/containers/Bundle/Application/9F1C/Klippa.app/main.jsbundle:1:20)',
    ].join('\n');
    const frames = buildExceptionProperties(error, { fatal: true, mechanism: 'global_handler' })
      .$exception_list[0].stacktrace?.frames;
    expect(frames?.map((f) => f.chunk_id)).toEqual([ID, ID]);
    expect(JSON.stringify(frames)).not.toContain('9F1C');
  });

  it('leaves frames without a chunk id when the bundle has none', () => {
    const error = new TypeError('x is not a function');
    error.stack = 'TypeError: x is not a function\n    at save (main.jsbundle:1:10)';
    const frame = buildExceptionProperties(error, { fatal: false, mechanism: 'global_handler' })
      .$exception_list[0].stacktrace?.frames[0];
    expect(frame).not.toHaveProperty('chunk_id');
  });
});
