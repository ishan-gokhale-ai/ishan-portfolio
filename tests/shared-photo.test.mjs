import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeSharedPhoto } from '../dist/upload/shared-photo.mjs';

const PREFIX = 'ISHAN_PHOTO_V1:';
const MAX_BYTES = 8 * 1024 * 1024;
// A real 2 x 3 pixel JPEG; image decoding itself belongs to the uploader.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDlqKKK8c9Q/9k=', 'base64');
const shared = bytes => PREFIX + bytes.toString('base64');

test('returns the exact shared JPEG bytes in an image/jpeg Blob', async () => {
  const photo = decodeSharedPhoto(shared(JPEG));
  assert.ok(photo instanceof Blob);
  assert.equal(photo.type, 'image/jpeg');
  assert.equal(photo.size, JPEG.length);
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), JPEG);
});

test('accepts native shortcut base64 wrapped with CR, LF, or CRLF', async () => {
  for (const separator of ['\r', '\n', '\r\n']) {
    const wrapped = JPEG.toString('base64').match(/.{1,64}/g).join(separator);
    const photo = decodeSharedPhoto(PREFIX + separator + wrapped + separator);
    assert.deepEqual(Buffer.from(await photo.arrayBuffer()), JPEG);
  }
});

test('does not interpret unrelated clipboard values or echo them in errors', () => {
  const secret = 'github_pat_private_do_not_reflect_123456789';
  const values = [null, undefined, 123, {}, '', secret, 'https://example.com/photo.jpg',
    '<img src="private.jpg">', JSON.stringify({ image: JPEG.toString('base64') }),
    'data:image/jpeg;base64,' + JPEG.toString('base64'), '\n' + shared(JPEG),
    shared(JPEG).replace('V1:', 'V2:'), shared(JPEG).replace('ISHAN', 'ishan')];
  for (const value of values) {
    assert.throws(() => decodeSharedPhoto(value), error => {
      assert.equal(error.message, 'Run the portfolio shortcut, then paste the photo here.');
      assert.ok(!error.message.includes(secret));
      return true;
    });
  }
});

test('requires canonical standard base64, including padding and zero pad bits', () => {
  for (const encoded of ['', '\r\n', '/9j/2Q', '/9j/2Q===', '/9j/2Q==A', '/9=j/2Q=',
    '_9j_2Q==', '/9j/2Q== ', '/9j/\t2Q==', '/9j/\u00a02Q==',
    '/9j/2R==', '/9gA/9l=', 'github_pat_private_do_not_reflect']) {
    assert.throws(() => decodeSharedPhoto(PREFIX + encoded), error => {
      assert.equal(error.message, 'The shared photo could not be read. Run the portfolio shortcut again.');
      return true;
    });
  }
});

test('requires a JPEG start and end, with no extra bytes after the end', () => {
  for (const bytes of [Buffer.alloc(0), Buffer.from([0xff, 0xd8]),
    Buffer.from('not a JPEG'), Buffer.concat([Buffer.from([0]), JPEG]),
    JPEG.subarray(1), JPEG.subarray(0, -1), Buffer.concat([JPEG, Buffer.from([0])])]) {
    assert.throws(() => decodeSharedPhoto(shared(bytes)), /shared photo could not be read/);
  }
});

test('caps raw clipboard length before stripping wrapped whitespace', () => {
  assert.throws(() => decodeSharedPhoto(PREFIX + '\n'.repeat(12 * 1024 * 1024)), /too large/);
});

test('accepts the 8 MB transport boundary and rejects one extra decoded byte', () => {
  // Marker-only fixtures isolate the size check; canvas validates image content.
  const bytes = Buffer.alloc(MAX_BYTES);
  bytes.set([0xff, 0xd8]);
  bytes.set([0xff, 0xd9], bytes.length - 2);
  assert.equal(decodeSharedPhoto(shared(bytes)).size, MAX_BYTES);
  const oversized = Buffer.alloc(MAX_BYTES + 1);
  oversized.set([0xff, 0xd8]);
  oversized.set([0xff, 0xd9], oversized.length - 2);
  // These encode to the same character count, so decoded size must be checked.
  assert.equal(bytes.toString('base64').length, oversized.toString('base64').length);
  assert.throws(() => decodeSharedPhoto(shared(oversized)), /too large/);
});
