// Fakes for the expo-file-system File / Directory / Paths API and the
// expo-image-manipulator context API, recording what the store does.
const mockCalls: string[] = [];
const mockExisting = new Set<string>();

jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) =>
    parts
      .map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri))
      .reduce((acc, part) => (acc === '' ? part : `${acc.replace(/\/$/, '')}/${part}`), '');
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = `${join(parts).replace(/\/$/, '')}/`;
    }
    create(options: unknown) {
      mockCalls.push(`mkdir ${this.uri} ${JSON.stringify(options)}`);
    }
  }
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockExisting.has(this.uri);
    }
    async move(dest: { uri: string }) {
      mockCalls.push(`move ${this.uri} -> ${dest.uri}`);
    }
    delete() {
      mockCalls.push(`delete ${this.uri}`);
    }
  }
  return { Directory, File, Paths: { document: new Directory('file:///doc/') } };
});

const mockReleased: string[] = [];
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: jest.fn((source: string) => {
      mockCalls.push(`manipulate ${source}`);
      type MockContext = {
        resize: (size: unknown) => MockContext;
        renderAsync: () => Promise<unknown>;
        release: () => void;
      };
      const context: MockContext = {
        resize: jest.fn((size: unknown): MockContext => {
          mockCalls.push(`resize ${JSON.stringify(size)}`);
          return context;
        }),
        renderAsync: jest.fn(async () => ({
          saveAsync: jest.fn(async (options: unknown) => {
            mockCalls.push(`save ${JSON.stringify(options)}`);
            return { uri: 'file:///tmp/manip.jpg', width: 1600, height: 1200 };
          }),
          release: () => mockReleased.push('image'),
        })),
        release: () => mockReleased.push('context'),
      };
      return context;
    }),
  },
}));
jest.mock('../mow/id', () => ({ generateId: jest.fn(() => 'gen-id-1') }));

import { FileSystemPhotoStore } from './FileSystemPhotoStore';

beforeEach(() => {
  mockCalls.length = 0;
  mockReleased.length = 0;
  mockExisting.clear();
});

describe('FileSystemPhotoStore.copyIntoStore', () => {
  it('downscales + JPEG-compresses the source (re-encode strips EXIF)', async () => {
    await new FileSystemPhotoStore().copyIntoStore('file:///picker/tmp.jpg');
    expect(mockCalls.slice(0, 3)).toEqual([
      'manipulate file:///picker/tmp.jpg',
      'resize {"width":1600}',
      'save {"compress":0.7,"format":"jpeg"}',
    ]);
  });

  it('releases the native image and context', async () => {
    await new FileSystemPhotoStore().copyIntoStore('file:///picker/tmp.jpg');
    expect(mockReleased.sort()).toEqual(['context', 'image']);
  });

  it('ensures the app-owned dir exists (idempotent mkdir -p)', async () => {
    await new FileSystemPhotoStore().copyIntoStore('file:///picker/tmp.jpg');
    expect(mockCalls).toContain(
      'mkdir file:///doc/mow-photos/ {"intermediates":true,"idempotent":true}',
    );
  });

  it('moves the re-encoded file into the app dir and returns its stable URI', async () => {
    const uri = await new FileSystemPhotoStore().copyIntoStore('file:///picker/tmp.jpg');
    expect(mockCalls).toContain('move file:///tmp/manip.jpg -> file:///doc/mow-photos/gen-id-1.jpg');
    expect(uri).toBe('file:///doc/mow-photos/gen-id-1.jpg');
  });
});

describe('FileSystemPhotoStore.deleteFile', () => {
  it('deletes an mockExisting file', async () => {
    mockExisting.add('file:///doc/mow-photos/x.jpg');
    await new FileSystemPhotoStore().deleteFile('file:///doc/mow-photos/x.jpg');
    expect(mockCalls).toEqual(['delete file:///doc/mow-photos/x.jpg']);
  });

  it('is a no-op for a missing file, so it never throws', async () => {
    await expect(
      new FileSystemPhotoStore().deleteFile('file:///doc/mow-photos/gone.jpg'),
    ).resolves.toBeUndefined();
    expect(mockCalls).toEqual([]);
  });

  it('is a no-op for an empty or undefined URI', async () => {
    await new FileSystemPhotoStore().deleteFile(undefined);
    await new FileSystemPhotoStore().deleteFile('');
    expect(mockCalls).toEqual([]);
  });
});
