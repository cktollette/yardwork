import { buildExceptionProperties, parseStack, scrubMessage } from './exception';

describe('scrubMessage', () => {
  it('keeps a plain engine message with an identifier in quotes', () => {
    expect(scrubMessage("Cannot read property 'hocInches' of undefined")).toBe(
      "Cannot read property 'hocInches' of undefined",
    );
  });

  it('redacts quoted text that is not a single identifier', () => {
    expect(scrubMessage('Unexpected value "scalped the back corner" in notes')).toBe(
      'Unexpected value [redacted] in notes',
    );
    expect(scrubMessage("bad city 'Fort Worth'")).toBe('bad city [redacted]');
    expect(scrubMessage('template `a b`')).toBe('template [redacted]');
  });

  it('replaces file URIs and paths, including photo file names', () => {
    const out = scrubMessage(
      'Could not copy file:///var/mobile/Containers/Data/Application/1B2C/Documents/photos/before-lk3j2.jpg to photos/after-99.jpg',
    );
    expect(out).toBe('Could not copy [url] to [path]');
    expect(out).not.toContain('before-lk3j2');
    expect(out).not.toContain('after-');
  });

  it('replaces an absolute path that is not a URL', () => {
    expect(scrubMessage('ENOENT /var/mobile/photos/x.jpg')).toBe('ENOENT [path]');
  });

  it('replaces every number, so coordinates and ids cannot survive', () => {
    const out = scrubMessage('No weather for 32.7767, -96.7970 (mow 1733200000000)');
    expect(out).toBe('No weather for #, -# (mow #)');
  });

  it('flattens to one line and truncates', () => {
    expect(scrubMessage('line one\n  line two')).toBe('line one line two');
    const long = scrubMessage('x'.repeat(500));
    expect(long.length).toBe(203);
    expect(long.endsWith('...')).toBe(true);
  });

  it('reads a non-string as empty', () => {
    expect(scrubMessage(undefined)).toBe('');
    expect(scrubMessage({ secret: 1 })).toBe('');
  });
});

describe('parseStack', () => {
  const hermesRelease = [
    'TypeError: Cannot read property of "my note text"',
    '    at saveMow (address at /var/containers/Bundle/Application/9F1C-UUID/Klippa.app/main.jsbundle:1:234567)',
    '    at anonymous (address at /var/containers/Bundle/Application/9F1C-UUID/Klippa.app/main.jsbundle:1:1200)',
    '    at apply (native)',
    '    at flushedQueue (address at /var/containers/Bundle/Application/9F1C-UUID/Klippa.app/main.jsbundle:1:99)',
  ].join('\n');

  it('parses Hermes release frames, oldest call first', () => {
    const frames = parseStack(hermesRelease);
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
    const json = JSON.stringify(parseStack(hermesRelease));
    expect(json).not.toContain('9F1C-UUID');
    expect(json).not.toContain('/var/');
    expect(json).not.toContain('my note text');
  });

  it('parses a dev-server frame and strips the query string', () => {
    const frames = parseStack(
      'Error: x\n    at render (http://localhost:8081/index.bundle?platform=ios&dev=true:120:45)',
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
    expect(parseStack('    at main.jsbundle:1:5')[0]).toMatchObject({
      function: '?',
      filename: 'main.jsbundle',
      lineno: 1,
      colno: 5,
    });
  });

  it('replaces a function name that is not a plain code name', () => {
    expect(parseStack("    at it's \"weird\" (main.jsbundle:1:5)")[0].function).toBe('?');
  });

  it('caps the number of frames', () => {
    const stack = Array.from({ length: 80 }, (_, i) => `    at f${i} (main.jsbundle:1:${i})`).join('\n');
    const frames = parseStack(stack);
    expect(frames).toHaveLength(50);
    // The newest 50 are kept; the newest call is last.
    expect(frames[frames.length - 1].function).toBe('f0');
  });

  it('reads a missing or non-string stack as no frames', () => {
    expect(parseStack(undefined)).toEqual([]);
    expect(parseStack(42)).toEqual([]);
    expect(parseStack('just a message')).toEqual([]);
  });
});

describe('buildExceptionProperties', () => {
  it('builds a fatal report from an Error', () => {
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

  it('never carries logged content from the message or the stack', () => {
    const note = 'PGR at 0.25 oz per 1000, lawn at 32.7767 -96.7970';
    const error = new Error(`Failed to save "${note}" to file:///docs/photos/after-77.jpg`);
    error.stack = `Error: Failed to save "${note}"\n    at save (main.jsbundle:1:10)`;
    const json = JSON.stringify(
      buildExceptionProperties(error, { fatal: false, mechanism: 'unhandled_rejection' }),
    );
    expect(json).not.toContain('PGR');
    expect(json).not.toContain('32.7767');
    expect(json).not.toContain('after-77');
    expect(json).toContain('"$exception_level":"error"');
    expect(json).toContain('unhandled_rejection');
  });

  it('reports only the JS type of a thrown non-Error', () => {
    const report = (value: unknown) =>
      buildExceptionProperties(value, { fatal: false, mechanism: 'unhandled_rejection' })
        .$exception_list[0];
    expect(report('my private note')).toEqual({
      type: 'Error',
      value: 'Non-Error value thrown (string)',
      mechanism: { handled: false, synthetic: false, type: 'unhandled_rejection' },
    });
    expect(report(undefined).value).toBe('Non-Error value thrown (undefined)');
    expect(report(null).value).toBe('Non-Error value thrown (null)');
    expect(report({ notes: 'secret' }).value).toBe('Non-Error value thrown (object)');
  });

  it('falls back to Error for a name that is not a plain type name', () => {
    const error = new Error('x');
    error.name = 'My note: scalped it';
    expect(
      buildExceptionProperties(error, { fatal: false, mechanism: 'global_handler' })
        .$exception_list[0].type,
    ).toBe('Error');
  });
});
