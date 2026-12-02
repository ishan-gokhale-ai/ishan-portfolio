// A static browser publisher. The token stays on the device and is sent only to GitHub.
// The only write destination is this portfolio's production branch.
const REPOSITORY = 'ishan-gokhale-ai/ishan-portfolio';
const BRANCH = 'main';
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_ATTEMPTS = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const encoder = new TextEncoder();

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
class GitHubError extends Error {
  constructor(status) { super('GitHub request failed'); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const sha256 = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const isSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value);

// Parse the JPEG structure, including progressive scans, and remove metadata.
// The client renders orientation into the pixels before sending its JPEG.
function cleanJpeg(bytes) {
  const bad = () => fail(400, 'Choose a valid JPEG photo.');
  if (bytes.length < 20 || bytes[0] !== 0xff || bytes[1] !== 0xd8) bad();
  const parts = [bytes.subarray(0, 2)];
  let offset = 2, width = 0, height = 0, scans = 0, quantization = false, huffman = false;
  const frames = new Set([0xc0, 0xc1, 0xc2]);
  while (offset < bytes.length) {
    const start = offset;
    if (bytes[offset++] !== 0xff) bad();
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9) {
      if (!width || !scans || !quantization || !huffman || offset !== bytes.length) bad();
      parts.push(bytes.subarray(start, offset));
      const result = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let cursor = 0;
      for (const part of parts) { result.set(part, cursor); cursor += part.length; }
      return { bytes: result, width, height };
    }
    if (!marker || marker === 0xd8 || marker === 1 || (marker >= 0xd0 && marker <= 0xd7) || offset + 2 > bytes.length) bad();
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    const end = offset + length;
    if (length < 2 || end > bytes.length) bad();
    if (frames.has(marker)) {
      if (width || length < 11 || bytes[offset + 2] !== 8) bad();
      height = (bytes[offset + 3] << 8) | bytes[offset + 4];
      width = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const components = bytes[offset + 7];
      if (![1, 3, 4].includes(components) || length !== 8 + 3 * components || !width || !height) bad();
      if (width > 4096 || height > 4096 || width * height > 16000000) {
        fail(400, 'Resize the photo to at most 4096 pixels per side and 16 megapixels.');
      }
    } else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      bad(); // Unsupported lossless/arithmetic JPEG frames.
    }
    if (marker === 0xdb) { if (length < 67) bad(); quantization = true; }
    if (marker === 0xc4) { if (length < 19) bad(); huffman = true; }
    if (marker === 0xda) {
      const components = bytes[offset + 2];
      if (!width || !quantization || !huffman || !components || length !== 6 + 2 * components) bad();
      scans++;
    }
    // APP1 contains EXIF/XMP; APP13 contains IPTC; COM contains comments.
    if (![0xe1, 0xed, 0xfe].includes(marker)) parts.push(bytes.subarray(start, end));
    offset = end;
    if (marker === 0xda) {
      const scanStart = offset;
      while (offset < bytes.length) {
        if (bytes[offset] !== 0xff) { offset++; continue; }
        const markerStart = offset++;
        while (bytes[offset] === 0xff) offset++;
        const next = bytes[offset];
        if (next === 0 || (next >= 0xd0 && next <= 0xd7)) { offset++; continue; }
        offset = markerStart;
        break;
      }
      if (offset === scanStart) bad();
      parts.push(bytes.subarray(scanStart, offset));
    }
  }
  bad();
}

async function readUpload(fields) {
  if (!fields || typeof fields !== 'object') fail(400, 'Enter the project details and choose a photo.');
  const field = (name, limit) => {
    const value = fields[name];
    if (typeof value !== 'string' || !value.trim()) fail(400, `Please enter ${name === 'wood' ? 'the wood type' : name === 'request_id' ? 'a valid upload ID' : name === 'position' ? 'a placement' : `a ${name}`}.`);
    const trimmed = value.trim();
    if (Array.from(trimmed).length > limit || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(trimmed) || (name !== 'description' && /[\r\n]/.test(trimmed))) {
      fail(400, `The ${name.replace('_', ' ')} is invalid or too long.`);
    }
    return trimmed;
  };
  const title = field('title', 120), wood = field('wood', 200), description = field('description', 1000);
  const position = field('position', 240), requestId = field('request_id', 36).toLowerCase();
  if (!UUID.test(requestId)) fail(400, 'The upload ID must be a UUID.');
  if (!['first', 'last'].includes(position) && !/^after:.+/.test(position)) fail(400, 'Choose a valid placement.');
  const file = fields.image;
  if (!(file instanceof Blob) || file.type.toLowerCase() !== 'image/jpeg') {
    fail(400, 'Choose a JPEG photo.');
  }
  if (!file.size || file.size > MAX_IMAGE) fail(413, 'Choose a photo under 8 MB.');
  const original = new Uint8Array(await file.arrayBuffer());
  const jpeg = cleanJpeg(original);
  const imageHash = hex(await sha256(jpeg.bytes));
  const fingerprint = hex(await sha256(encoder.encode(JSON.stringify({
    title, wood, description, position, image: hex(await sha256(original)),
  }))));
  return { title, wood, description, position, requestId, id: `upload-${requestId}`, jpeg, imageHash, fingerprint };
}

function base64(bytes) {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 32768) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  return btoa(chunks.join(''));
}

function github(fetcher, token, signal) {
  return async (path, method = 'GET', data) => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const result = await fetcher(`https://api.github.com/repos/${REPOSITORY}${path}`, {
      method, mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', signal,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
        ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
    if (!result.ok) throw new GitHubError(result.status);
    return result.json();
  };
}

async function headSha(api) {
  const ref = await api(`/git/ref/heads/${BRANCH}`);
  if (!isSha(ref.object?.sha)) throw new Error('Invalid GitHub reference');
  return ref.object.sha;
}

async function snapshot(api) {
  const head = await headSha(api);
  const read = async path => {
    const file = await api(`/contents/${path}?ref=${head}`);
    if (file.encoding !== 'base64' || typeof file.content !== 'string' || file.content.length > 3000000) throw new Error('Invalid manifest');
    const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  };
  const [commit, content, photos] = await Promise.all([api(`/git/commits/${head}`), read('content.json'), read('photos.json')]);
  if (!isSha(commit.tree?.sha) || !Array.isArray(content) || !Array.isArray(photos) || content.length !== photos.length ||
      content.some(p => !p || !['id', 'title', 'wood', 'sentence'].every(k => typeof p[k] === 'string') || !p.id) ||
      new Set(content.map(p => p.id)).size !== content.length ||
      photos.some(p => !p || !Array.isArray(p.variants) || !p.variants.length || p.variants.some(v => typeof v.path !== 'string'))) {
    throw new Error('Portfolio manifests do not match');
  }
  return { head, tree: commit.tree.sha, content, photos };
}

const publishing = (upload, commit, idempotent = false) => ({
  status: 'publishing', id: upload.id, url: `https://ishangokhale.com/#${upload.id}`, commit, ...(idempotent ? { idempotent: true } : {}),
});

async function publishUpload(api, upload) {
  let imageBlob;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const current = await snapshot(api);
    const existing = current.content.find(p => p.id === upload.id);
    if (existing) {
      if (existing.upload_sha256 !== upload.fingerprint) {
        const error = new HttpError(409, 'An earlier version of this draft was already submitted. Review it on your portfolio before adding another project.');
        error.projectId = upload.id;
        throw error;
      }
      return publishing(upload, current.head, true);
    }
    let index;
    if (upload.position === 'first') index = 0;
    else if (upload.position === 'last') index = current.content.length;
    else {
      const anchor = current.content.findIndex(p => p.id === upload.position.slice(6));
      if (anchor < 0) fail(409, 'That placement is no longer available. Refresh the project list and choose again.');
      index = anchor + 1;
    }
    const imagePath = `assets/projects/uploads/${upload.requestId}.jpg`;
    current.content.splice(index, 0, { id: upload.id, title: upload.title, wood: upload.wood,
      sentence: upload.description, upload_sha256: upload.fingerprint });
    current.photos.splice(index, 0, { number: index + 1, source: `${upload.id}.jpg`, sha256: upload.imageHash,
      width: upload.jpeg.width, height: upload.jpeg.height,
      variants: [{ path: `/${imagePath}`, width: upload.jpeg.width, height: upload.jpeg.height }] });
    current.photos.forEach((photo, i) => { photo.number = i + 1; });
    if (!imageBlob) {
      imageBlob = await api('/git/blobs', 'POST', { content: base64(upload.jpeg.bytes), encoding: 'base64' });
      if (!isSha(imageBlob.sha)) throw new Error('Invalid GitHub blob');
    }
    const tree = await api('/git/trees', 'POST', { base_tree: current.tree, tree: [
      { path: 'content.json', mode: '100644', type: 'blob', content: `${JSON.stringify(current.content, null, 2)}\n` },
      { path: 'photos.json', mode: '100644', type: 'blob', content: `${JSON.stringify(current.photos, null, 2)}\n` },
      { path: `dist/${imagePath}`, mode: '100644', type: 'blob', sha: imageBlob.sha },
    ] });
    if (!isSha(tree.sha)) throw new Error('Invalid GitHub tree');
    const commit = await api('/git/commits', 'POST', {
      message: `Add ${upload.title} from iPhone`, tree: tree.sha, parents: [current.head],
    });
    if (!isSha(commit.sha)) throw new Error('Invalid GitHub commit');
    try {
      await api(`/git/refs/heads/${BRANCH}`, 'PATCH', { sha: commit.sha, force: false });
      return publishing(upload, commit.sha);
    } catch (error) {
      // A validation/rules error is not a concurrency conflict. Retry only when
      // the branch actually moved, rebuilding both manifests from its new head.
      if (!(error instanceof GitHubError) || ![409, 422].includes(error.status) || await headSha(api) === current.head) throw error;
      if (attempt === MAX_ATTEMPTS - 1) fail(409, 'The portfolio changed during publishing. Retry this same upload.');
    }
  }
}

function safeError(error, signal) {
  if (error instanceof HttpError) return error;
  if (signal?.aborted || ['AbortError', 'TimeoutError'].includes(error?.name)) {
    return new HttpError(408, 'The request timed out or was cancelled. Retry the same upload.');
  }
  if (error instanceof GitHubError) {
    if (error.status === 401) return new HttpError(401, 'The GitHub token is invalid, expired, or revoked. Enter a new token.');
    if (error.status === 403) return new HttpError(403, 'GitHub refused the request. Check this token’s repository access and Contents: Read and write permission, or try again later.');
    if (error.status === 404) return new HttpError(404, 'This token cannot access the portfolio. Grant it access to ishan-gokhale-ai/ishan-portfolio.');
    if (error.status === 429) return new HttpError(429, 'GitHub is receiving too many requests. Wait a little, then retry the same upload.');
    if ([409, 422].includes(error.status)) return new HttpError(error.status, 'GitHub could not update the portfolio. Check that your token can write to the main branch, then retry.');
  }
  return new HttpError(502, 'The request to GitHub could not be completed. Please retry.');
}

// No account credentials or destination settings are embedded in this module.
// Provide a repo-only fine-grained token locally, and a timeout signal per operation.
export function createPublisher(token, fetcher = globalThis.fetch) {
  if (typeof token !== 'string') fail(401, 'Enter your fine-grained GitHub token.');
  const credential = token.trim();
  if (credential.length > 512 || !/^github_pat_[A-Za-z0-9_]{20,}$/.test(credential)) {
    fail(401, 'Enter a fine-grained GitHub token beginning with github_pat_.');
  }
  const operation = async (options, action) => {
    const signal = options?.signal;
    try {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      return await action(github(fetcher, credential, signal));
    } catch (error) { throw safeError(error, signal); }
  };
  return {
    listProjects(options = {}) {
      return operation(options, async api => {
        const { content, photos } = await snapshot(api);
        const projects = content.map((p, i) => ({ id: p.id, title: p.title, wood: p.wood, thumbnail: photos[i].variants[0].path }));
        const positions = Object.fromEntries([['First', 'first'], ['Last', 'last'],
          ...projects.map((p, i) => [`After ${i + 1}. ${p.title}`, `after:${p.id}`])]);
        return { projects, choices: Object.keys(positions), positions };
      });
    },
    publish(fields, options = {}) {
      return operation(options, async api => publishUpload(api, await readUpload(fields)));
    },
  };
}
