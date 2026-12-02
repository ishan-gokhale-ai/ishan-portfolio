const PREFIX = 'ISHAN_PHOTO_V1:';
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_TEXT = 12 * 1024 * 1024;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const unreadable = () => new Error('The shared photo could not be read. Run the portfolio shortcut again.');
const tooLarge = () => new Error('This shared photo is too large. Run the shortcut again with a smaller photo.');

// Decode only the shortcut's explicit transport format. The caller must still
// decode the JPEG as an image before displaying or publishing its pixels.
export function decodeSharedPhoto(text) {
  if (typeof text !== 'string' || !text.startsWith(PREFIX)) {
    throw new Error('Run the portfolio shortcut, then paste the photo here.');
  }
  if (text.length > MAX_TEXT) throw tooLarge();
  const encoded = text.slice(PREFIX.length).replace(/[\r\n]/g, '');
  if (encoded.length > 4 * Math.ceil(MAX_BYTES / 3)) throw tooLarge();
  if (!encoded.length || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw unreadable();
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  const length = encoded.length / 4 * 3 - padding;
  if (length > MAX_BYTES) throw tooLarge();
  // Reject nonzero unused bits, which forgiving decoders otherwise accept.
  const lastValue = ALPHABET.indexOf(encoded[encoded.length - padding - 1]);
  if (length < 4 || (padding === 2 && (lastValue & 15)) || (padding === 1 && (lastValue & 3))) throw unreadable();
  let binary;
  try { binary = atob(encoded); } catch { throw unreadable(); }
  if (binary.length !== length || binary.charCodeAt(0) !== 0xff || binary.charCodeAt(1) !== 0xd8 ||
      binary.charCodeAt(length - 2) !== 0xff || binary.charCodeAt(length - 1) !== 0xd9) throw unreadable();
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'image/jpeg' });
}
