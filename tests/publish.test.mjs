import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createHandler } from '../functions/api/publish.js';

const TOKEN = 'private-upload-key-with-at-least-32-characters';
const ENV = { PORTFOLIO_UPLOAD_TOKEN: TOKEN, PORTFOLIO_GITHUB_TOKEN: 'test-github-token-secret' };
const ID = '12a45678-1234-4234-8234-123456789abc';
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDlqKKK8c9Q/9k=', 'base64');
const PROGRESSIVE = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wgARCAADAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUAQEAAAAAAAAAAAAAAAAAAAAE/9oADAMBAAIQAxAAAAGUBq//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAn//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AX//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AX//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/An//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IX//2gAMAwEAAgADAAAAEPP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/EH//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/EH//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/EH//2Q==', 'base64');
const sha = n => n.toString(16).padStart(40, '0');
const copy = value => structuredClone(value);
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
const project = (id, title = id) => ({ id, title, wood: 'Maple', sentence: 'Made by hand.' });
const photo = (id, number) => ({ number, source: `${id}.jpg`, width: 2, height: 3,
  variants: [{ path: `/assets/projects/${id}.webp`, width: 2, height: 3 }] });

class GitHub {
  constructor() {
    this.counter = 10;
    this.head = sha(1);
    this.states = new Map([[this.head, { tree: sha(2), content: [project('chair', 'Child’s rocking chair'), project('bowl', 'Bowl')],
      photos: [photo('chair', 1), photo('bowl', 2)] }]]);
    this.trees = new Map(); this.commits = new Map(); this.blobs = new Map(); this.calls = []; this.updates = [];
    this.fetch = this.fetch.bind(this);
  }
  next() { return sha(this.counter++); }
  get state() { return this.states.get(this.head); }
  externalChange(change) {
    const state = copy(this.state); change(state);
    state.tree = this.next(); this.head = this.next(); this.states.set(this.head, state);
  }
  async fetch(url, init) {
    assert.equal(new URL(url).origin, 'https://api.github.com');
    assert.equal(init.headers.Authorization, `Bearer ${ENV.PORTFOLIO_GITHUB_TOKEN}`);
    const route = new URL(url).pathname.replace('/repos/ishan-gokhale-ai/ishan-portfolio', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    this.calls.push({ route, method: init.method, body, url });
    if (this.failure) return json({ message: `upstream leak: ${TOKEN} ${ENV.PORTFOLIO_GITHUB_TOKEN}` }, this.failure);
    if (route === '/git/ref/heads/main') return json({ object: { sha: this.head } });
    if (route.startsWith('/git/commits/') && init.method === 'GET') {
      const state = this.states.get(route.split('/').at(-1));
      assert.ok(state); return json({ tree: { sha: state.tree } });
    }
    if (route.startsWith('/contents/')) {
      const requestedHead = new URL(url).searchParams.get('ref');
      assert.match(requestedHead, /^[a-f0-9]{40}$/);
      const state = this.states.get(requestedHead);
      const value = route.endsWith('content.json') ? state.content : state.photos;
      return json({ encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64') });
    }
    if (route === '/git/blobs') {
      assert.equal(body.encoding, 'base64');
      const id = this.next(); this.blobs.set(id, Buffer.from(body.content, 'base64')); return json({ sha: id }, 201);
    }
    if (route === '/git/trees') {
      assert.equal(body.tree.length, 3);
      assert.deepEqual(body.tree.map(e => e.path).slice(0, 2), ['content.json', 'photos.json']);
      assert.ok([...this.states.values()].some(s => s.tree === body.base_tree));
      const id = this.next();
      this.trees.set(id, { tree: id, content: JSON.parse(body.tree[0].content), photos: JSON.parse(body.tree[1].content), image: body.tree[2] });
      return json({ sha: id }, 201);
    }
    if (route === '/git/commits') {
      assert.equal(body.parents.length, 1);
      assert.ok(this.states.has(body.parents[0]));
      const id = this.next(); this.commits.set(id, { ...body, state: this.trees.get(body.tree) }); return json({ sha: id }, 201);
    }
    if (route === '/git/refs/heads/main') {
      assert.equal(body.force, false);
      if (this.beforeUpdate) { const action = this.beforeUpdate; this.beforeUpdate = null; action(this); }
      const commit = this.commits.get(body.sha);
      if (this.refFailure) return json({ message: 'Reference rule rejected; upstream detail is secret.' }, this.refFailure);
      if (commit.parents[0] !== this.head) return json({ message: 'Update is not a fast forward' }, 422);
      this.head = body.sha; this.states.set(this.head, copy(commit.state)); this.updates.push(body.sha);
      return json({ object: { sha: body.sha } });
    }
    assert.fail(`Unexpected GitHub request: ${init.method} ${route}`);
  }
}

function request(fields = {}, options = {}) {
  const form = new FormData();
  const values = { title: 'New bowl', wood: 'Walnut | Maple', description: 'Hand turned, with a soft edge.', position: 'first', request_id: ID, ...fields };
  for (const [key, value] of Object.entries(values)) if (value !== undefined) form.set(key, value);
  form.set('image', new File([options.image ?? JPEG], '../../untrusted-name.jpg', { type: options.type ?? 'image/jpeg' }));
  if (options.duplicate) form.append('title', 'Duplicate');
  const headers = { Authorization: `Bearer ${options.token ?? TOKEN}`, ...(options.headers ?? {}) };
  return new Request('https://ishangokhale.com/api/publish', { method: 'POST', headers, body: form });
}
const run = (mock, req, env = ENV) => createHandler(mock.fetch)({ request: req, env });
const writes = mock => mock.calls.filter(c => c.method !== 'GET');

test('fails closed on missing/weak configuration and authenticates before reading the body', async () => {
  const mock = new GitHub(); let reads = 0;
  const unread = { method: 'POST', url: 'https://ishangokhale.com/api/publish', headers: new Headers(),
    get body() { reads++; throw new Error('Body must not be read'); } };
  for (const env of [{}, { ...ENV, PORTFOLIO_UPLOAD_TOKEN: 'short' }, { ...ENV, PORTFOLIO_GITHUB_TOKEN: '' }]) {
    assert.equal((await run(mock, unread, env)).status, 503);
  }
  assert.equal((await run(mock, unread)).status, 401);
  unread.headers.set('Authorization', 'Bearer wrong');
  assert.equal((await run(mock, unread)).status, 401);
  assert.equal(reads, 0); assert.equal(mock.calls.length, 0);
});

test('allows same-origin browser calls and originless Shortcuts, rejects other origins without CORS', async () => {
  const mock = new GitHub();
  const rejected = await run(mock, request({}, { headers: { Origin: 'https://untrusted.example' } }));
  assert.equal(rejected.status, 403); assert.equal(mock.calls.length, 0);
  assert.equal(rejected.headers.get('Access-Control-Allow-Origin'), null);
  const req = new Request('https://ishangokhale.com/api/publish', { headers: { Authorization: `Bearer ${TOKEN}`, Origin: 'https://ishangokhale.com' } });
  assert.equal((await run(mock, req)).status, 200);
});

test('GET provides stable positions and thumbnails from one pinned branch snapshot', async () => {
  const mock = new GitHub();
  const result = await run(mock, new Request('https://ishangokhale.com/api/publish', { headers: { Authorization: `Bearer ${TOKEN}` } }));
  assert.equal(result.status, 200); assert.equal(result.headers.get('Cache-Control'), 'no-store');
  const body = await result.json();
  assert.deepEqual(body.choices, ['First', 'Last', 'After 1. Child’s rocking chair', 'After 2. Bowl']);
  assert.equal(body.positions['After 1. Child’s rocking chair'], 'after:chair');
  assert.deepEqual(body.projects[0], { id: 'chair', title: 'Child’s rocking chair', wood: 'Maple', thumbnail: '/assets/projects/chair.webp' });
  assert.equal(writes(mock).length, 0);
});

test('rejects invalid fields, repeated fields, invalid placements and malformed images before writing', async t => {
  const invalids = [
    [{ title: ' ' }, {}], [{ wood: '' }, {}], [{ description: '' }, {}], [{ title: 'x'.repeat(121) }, {}],
    [{ wood: 'x'.repeat(201) }, {}], [{ description: 'x'.repeat(1001) }, {}], [{ title: 'bad\nname' }, {}],
    [{ title: '\0name' }, {}], [{ request_id: '../../overwrite' }, {}], [{ position: '' }, {}], [{ position: 'whatever' }, {}],
    [{}, { duplicate: true }], [{}, { type: 'image/png' }], [{}, { image: Buffer.from('not an image') }],
    [{}, { image: JPEG.subarray(0, JPEG.length - 2) }], [{}, { image: Buffer.concat([JPEG, Buffer.from('<script>bad</script>')]) }],
  ];
  for (const [index, [fields, options]] of invalids.entries()) await t.test(`invalid case ${index + 1}`, async () => {
    const mock = new GitHub(); const result = await run(mock, request(fields, options));
    assert.equal(result.status, 400, await result.text()); assert.equal(writes(mock).length, 0);
  });
  const mock = new GitHub();
  assert.equal((await run(mock, request({ position: 'after:removed-project' }))).status, 409);
  assert.equal(writes(mock).length, 0);
});

test('enforces dimensions, actual image size and a bounded streamed request', async () => {
  for (const [width, height] of [[4097, 3], [4096, 4096]]) {
    const bytes = Buffer.from(JPEG); const sof = bytes.indexOf(Buffer.from([0xff, 0xc0]));
    bytes.writeUInt16BE(height, sof + 5); bytes.writeUInt16BE(width, sof + 7);
    assert.equal((await run(new GitHub(), request({}, { image: bytes }))).status, 400);
  }
  const big = Buffer.alloc(8 * 1024 * 1024 + 1);
  assert.equal((await run(new GitHub(), request({}, { image: big }))).status, 413);
  let cancelled = false;
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(8 * 1024 * 1024 + 65537)); }, cancel() { cancelled = true; } });
  const req = new Request('https://ishangokhale.com/api/publish', { method: 'POST', duplex: 'half', body: stream,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'multipart/form-data; boundary=test' } });
  assert.equal((await run(new GitHub(), req)).status, 413); assert.equal(cancelled, true);
});

test('publishes an atomic three-file commit and strips EXIF, IPTC and comments', async () => {
  const segment = (marker, text) => { const value = Buffer.from(text); const header = Buffer.from([0xff, marker, 0, 0]); header.writeUInt16BE(value.length + 2, 2); return Buffer.concat([header, value]); };
  const image = Buffer.concat([JPEG.subarray(0, 2), segment(0xe1, 'Exif\0GPS-secret'), segment(0xed, 'IPTC-secret'), segment(0xfe, 'private comment'), JPEG.subarray(2)]);
  const mock = new GitHub(); const result = await run(mock, request({}, { image }));
  assert.equal(result.status, 202, await result.clone().text());
  const body = await result.json();
  assert.equal(body.status, 'publishing'); assert.equal(body.id, `upload-${ID}`); assert.equal(body.commit, mock.head);
  assert.equal(body.url, `https://ishangokhale.com/#upload-${ID}`);
  assert.deepEqual(mock.state.content.map(p => p.id), [`upload-${ID}`, 'chair', 'bowl']);
  assert.deepEqual(mock.state.photos.map(p => p.number), [1, 2, 3]);
  assert.equal(mock.state.content[0].wood, 'Walnut | Maple');
  assert.match(mock.state.content[0].upload_sha256, /^[a-f0-9]{64}$/);
  assert.equal(mock.state.photos[0].width, 2); assert.equal(mock.state.photos[0].height, 3);
  assert.equal(mock.state.photos[0].sha256, createHash('sha256').update(JPEG).digest('hex'));
  assert.equal(mock.state.image.path, `dist/assets/projects/uploads/${ID}.jpg`);
  assert.deepEqual(mock.blobs.get(mock.state.image.sha), JPEG);
  assert.equal(mock.updates.length, 1);
  assert.deepEqual(writes(mock).map(c => c.route), ['/git/blobs', '/git/trees', '/git/commits', '/git/refs/heads/main']);
});

test('supports last/after insertion and a real progressive JPEG', async () => {
  for (const [position, expected] of [['last', ['chair', 'bowl', `upload-${ID}`]], ['after:chair', ['chair', `upload-${ID}`, 'bowl']]]) {
    const mock = new GitHub(); const result = await run(mock, request({ position }));
    assert.equal(result.status, 202); assert.deepEqual(mock.state.content.map(p => p.id), expected);
    assert.deepEqual(mock.state.photos.map(p => p.number), [1, 2, 3]);
  }
  const result = await run(new GitHub(), request({}, { image: PROGRESSIVE }));
  assert.equal(result.status, 202, await result.text());
});

test('retries of the same ID are idempotent and changed content is rejected', async () => {
  const mock = new GitHub(); assert.equal((await run(mock, request())).status, 202);
  const count = writes(mock).length;
  const again = await run(mock, request());
  assert.equal(again.status, 202); assert.equal((await again.json()).idempotent, true);
  assert.equal(writes(mock).length, count); assert.equal(mock.updates.length, 1);
  for (const changes of [{ title: 'Different' }, { wood: 'Different' }, { description: 'Different' }, { position: 'last' }]) {
    assert.equal((await run(mock, request(changes))).status, 409);
  }
  assert.equal((await run(mock, request({}, { image: PROGRESSIVE }))).status, 409);
  assert.equal(writes(mock).length, count);
});

test('a concurrent change is preserved and a stable after-anchor is recomputed', async () => {
  const mock = new GitHub();
  mock.beforeUpdate = gh => gh.externalChange(state => {
    state.content.unshift(project('external')); state.photos.unshift(photo('external', 1));
    state.content[1].title = 'Edited concurrently';
  });
  const result = await run(mock, request({ position: 'after:chair' }));
  assert.equal(result.status, 202, await result.text());
  assert.deepEqual(mock.state.content.map(p => p.id), ['external', 'chair', `upload-${ID}`, 'bowl']);
  assert.equal(mock.state.content[1].title, 'Edited concurrently');
  assert.deepEqual(mock.state.photos.map(p => p.number), [1, 2, 3, 4]);
  assert.equal(mock.updates.length, 1);
  assert.equal(mock.calls.filter(c => c.route === '/git/blobs').length, 1);
  assert.equal(mock.calls.filter(c => c.route === '/git/refs/heads/main').length, 2);
});

test('a lost/racing response with the same request ID does not publish twice', async () => {
  const mock = new GitHub();
  mock.beforeUpdate = gh => {
    const [commitId, commit] = [...gh.commits].at(-1);
    // Another request already published precisely this upload before our ref update.
    gh.head = commitId; gh.states.set(commitId, copy(commit.state));
  };
  const result = await run(mock, request());
  assert.equal(result.status, 202); assert.equal((await result.json()).idempotent, true);
  assert.equal(mock.state.content.filter(p => p.id === `upload-${ID}`).length, 1);
  assert.equal(mock.calls.filter(c => c.route === '/git/commits').length, 1);
});

test('reference rule failures do not overwrite or retry and upstream details are sanitized', async () => {
  const mock = new GitHub(); mock.refFailure = 422;
  const originalHead = mock.head;
  const result = await run(mock, request());
  assert.equal(result.status, 502); assert.equal(mock.head, originalHead);
  assert.deepEqual(mock.state.content.map(p => p.id), ['chair', 'bowl']);
  assert.equal(mock.calls.filter(c => c.route === '/git/refs/heads/main').length, 1);
  const failed = new GitHub(); failed.failure = 401;
  const failure = await run(failed, request()); const body = await failure.text();
  assert.equal(failure.status, 502); assert.ok(!body.includes(TOKEN)); assert.ok(!body.includes(ENV.PORTFOLIO_GITHUB_TOKEN));
  assert.deepEqual(Object.keys(JSON.parse(body)), ['error']);
});

test('if a concurrent edit removes the chosen anchor, publication stops without appending', async () => {
  const mock = new GitHub();
  mock.beforeUpdate = gh => gh.externalChange(state => { state.content.shift(); state.photos.shift(); });
  assert.equal((await run(mock, request({ position: 'after:chair' }))).status, 409);
  assert.deepEqual(mock.state.content.map(p => p.id), ['bowl']); assert.equal(mock.updates.length, 0);
});
