import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createPublisher } from '../dist/upload/github-publisher.mjs';

const TOKEN = 'github_pat_11TESTFAKE0123456789_abcdefghijklmnopqrstuvwxyz';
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
    assert.ok(new URL(url).pathname.startsWith('/repos/ishan-gokhale-ai/ishan-portfolio/'));
    assert.equal(init.mode, 'cors'); assert.equal(init.credentials, 'omit');
    assert.equal(init.cache, 'no-store'); assert.equal(init.redirect, 'error');
    assert.deepEqual(Object.keys(init.headers).sort(), init.body ? ['Accept', 'Authorization', 'Content-Type'] : ['Accept', 'Authorization']);
    if (this.signal) assert.equal(init.signal, this.signal);
    assert.ok(!url.includes(TOKEN)); assert.ok(!init.body?.includes(TOKEN));
    assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
    const route = new URL(url).pathname.replace('/repos/ishan-gokhale-ai/ishan-portfolio', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    this.calls.push({ route, method: init.method, body, url });
    if (this.failure) return json({ message: `upstream leak: ${TOKEN}` }, this.failure);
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

function fields(overrides = {}, options = {}) {
  return { title: 'New bowl', wood: 'Walnut | Maple', description: 'Hand turned, with a soft edge.',
    position: 'first', request_id: ID,
    image: new File([options.image ?? JPEG], '../../untrusted-name.jpg', { type: options.type ?? 'image/jpeg' }), ...overrides };
}
const publisher = mock => createPublisher(TOKEN, mock.fetch);
const writes = mock => mock.calls.filter(c => c.method !== 'GET');
const status = expected => error => error instanceof Error && error.status === expected;

test('requires a fine-grained token and never reflects invalid credential values', () => {
  const mock = new GitHub();
  for (const token of [null, undefined, '', ' ', 'ghp_classic_token_is_not_supported', 'github_pat_short', `${TOKEN} bad`, `github_pat_${'x'.repeat(600)}`]) {
    assert.throws(() => createPublisher(token, mock.fetch), error => {
      assert.equal(error.status, 401);
      assert.ok(!error.message.includes(String(token)) || !token || token.trim() === '');
      return true;
    });
  }
  assert.equal(mock.calls.length, 0);
});

test('lists stable positions and thumbnails from one pinned snapshot using private CORS transport', async () => {
  const mock = new GitHub(); mock.signal = new AbortController().signal;
  const body = await publisher(mock).listProjects({ signal: mock.signal });
  assert.deepEqual(body.choices, ['First', 'Last', 'After 1. Child’s rocking chair', 'After 2. Bowl']);
  assert.equal(body.positions['After 1. Child’s rocking chair'], 'after:chair');
  assert.deepEqual(body.projects[0], { id: 'chair', title: 'Child’s rocking chair', wood: 'Maple', thumbnail: '/assets/projects/chair.webp' });
  assert.equal(writes(mock).length, 0);
});

test('rejects invalid fields, placements and malformed images before writing', async t => {
  const invalids = [
    [{ title: ' ' }, {}], [{ wood: '' }, {}], [{ description: '' }, {}], [{ title: 'x'.repeat(121) }, {}],
    [{ wood: 'x'.repeat(201) }, {}], [{ description: 'x'.repeat(1001) }, {}], [{ title: 'bad\nname' }, {}],
    [{ title: '\0name' }, {}], [{ request_id: '../../overwrite' }, {}], [{ position: '' }, {}], [{ position: 'whatever' }, {}],
    [{ image: null }, {}], [{}, { type: 'image/png' }], [{}, { image: Buffer.from('not an image') }],
    [{}, { image: JPEG.subarray(0, JPEG.length - 2) }], [{}, { image: Buffer.concat([JPEG, Buffer.from('<script>bad</script>')]) }],
  ];
  for (const [index, [overrides, options]] of invalids.entries()) await t.test(`invalid case ${index + 1}`, async () => {
    const mock = new GitHub();
    await assert.rejects(() => publisher(mock).publish(fields(overrides, options)), status(400));
    assert.equal(writes(mock).length, 0);
  });
  const mock = new GitHub();
  await assert.rejects(() => publisher(mock).publish(fields({ position: 'after:removed-project' })), status(409));
  assert.equal(writes(mock).length, 0);
});

test('enforces dimensions and checks actual image size before reading it', async () => {
  for (const [width, height] of [[4097, 3], [4096, 4096]]) {
    const bytes = Buffer.from(JPEG); const sof = bytes.indexOf(Buffer.from([0xff, 0xc0]));
    bytes.writeUInt16BE(height, sof + 5); bytes.writeUInt16BE(width, sof + 7);
    await assert.rejects(() => publisher(new GitHub()).publish(fields({}, { image: bytes })), status(400));
  }
  const big = new Blob([Buffer.alloc(8 * 1024 * 1024 + 1)], { type: 'image/jpeg' });
  big.arrayBuffer = () => assert.fail('Oversized photo must not be read');
  await assert.rejects(() => publisher(new GitHub()).publish(fields({ image: big })), status(413));
});

test('publishes one atomic three-file commit and strips EXIF, IPTC and comments', async () => {
  const segment = (marker, text) => { const value = Buffer.from(text); const header = Buffer.from([0xff, marker, 0, 0]); header.writeUInt16BE(value.length + 2, 2); return Buffer.concat([header, value]); };
  const image = Buffer.concat([JPEG.subarray(0, 2), segment(0xe1, 'Exif\0GPS-secret'), segment(0xed, 'IPTC-secret'), segment(0xfe, 'private comment'), JPEG.subarray(2)]);
  const mock = new GitHub(); mock.signal = new AbortController().signal;
  const body = await publisher(mock).publish(fields({}, { image }), { signal: mock.signal });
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
    const mock = new GitHub(); await publisher(mock).publish(fields({ position }));
    assert.deepEqual(mock.state.content.map(p => p.id), expected);
    assert.deepEqual(mock.state.photos.map(p => p.number), [1, 2, 3]);
  }
  assert.equal((await publisher(new GitHub()).publish(fields({}, { image: PROGRESSIVE }))).status, 'publishing');
});

test('same-ID retries are idempotent while changed content, placement or image is rejected', async () => {
  const mock = new GitHub(); await publisher(mock).publish(fields());
  const count = writes(mock).length;
  const again = await publisher(mock).publish(fields());
  assert.equal(again.idempotent, true);
  assert.equal(writes(mock).length, count); assert.equal(mock.updates.length, 1);
  const submittedDraft = error => {
    assert.equal(error.status, 409);
    assert.equal(error.projectId, `upload-${ID}`);
    assert.equal(error.message, 'An earlier version of this draft was already submitted. Review it on your portfolio before adding another project.');
    return true;
  };
  for (const changes of [{ title: 'Different' }, { wood: 'Different' }, { description: 'Different' }, { position: 'last' }]) {
    await assert.rejects(() => publisher(mock).publish(fields(changes)), submittedDraft);
  }
  await assert.rejects(() => publisher(mock).publish(fields({}, { image: PROGRESSIVE })), submittedDraft);
  assert.equal(writes(mock).length, count);
});

test('concurrent changes are preserved and placement is recomputed using its stable anchor', async () => {
  const mock = new GitHub();
  mock.beforeUpdate = gh => gh.externalChange(state => {
    state.content.unshift(project('external')); state.photos.unshift(photo('external', 1));
    state.content[1].title = 'Edited concurrently';
  });
  await publisher(mock).publish(fields({ position: 'after:chair' }));
  assert.deepEqual(mock.state.content.map(p => p.id), ['external', 'chair', `upload-${ID}`, 'bowl']);
  assert.equal(mock.state.content[1].title, 'Edited concurrently');
  assert.deepEqual(mock.state.photos.map(p => p.number), [1, 2, 3, 4]);
  assert.equal(mock.updates.length, 1);
  assert.equal(mock.calls.filter(c => c.route === '/git/blobs').length, 1);
  assert.equal(mock.calls.filter(c => c.route === '/git/refs/heads/main').length, 2);
});

test('a concurrent publish of the same request ID does not publish twice', async () => {
  const mock = new GitHub();
  mock.beforeUpdate = gh => {
    const [commitId, commit] = [...gh.commits].at(-1);
    gh.head = commitId; gh.states.set(commitId, copy(commit.state));
  };
  const result = await publisher(mock).publish(fields());
  assert.equal(result.idempotent, true);
  assert.equal(mock.state.content.filter(p => p.id === `upload-${ID}`).length, 1);
  assert.equal(mock.calls.filter(c => c.route === '/git/commits').length, 1);
});

test('reference rule rejection does not retry, force-update, or publish partial content', async () => {
  const mock = new GitHub(); mock.refFailure = 422;
  const originalHead = mock.head;
  await assert.rejects(() => publisher(mock).publish(fields()), status(422));
  assert.equal(mock.head, originalHead);
  assert.deepEqual(mock.state.content.map(p => p.id), ['chair', 'bowl']);
  assert.equal(mock.calls.filter(c => c.route === '/git/refs/heads/main').length, 1);
});

test('remote and network errors never disclose token values or upstream error text', async () => {
  for (const [remoteStatus, expected] of [[401, 401], [403, 403], [404, 404], [429, 429], [500, 502]]) {
    const mock = new GitHub(); mock.failure = remoteStatus;
    await assert.rejects(() => publisher(mock).listProjects(), error => {
      assert.equal(error.status, expected); assert.ok(!error.message.includes(TOKEN));
      assert.ok(!error.message.includes('upstream leak')); return true;
    });
  }
  const leakingFetch = async () => { throw new Error(`Network failure for ${TOKEN}`); };
  await assert.rejects(() => createPublisher(TOKEN, leakingFetch).listProjects(), error => {
    assert.equal(error.status, 502); assert.ok(!error.message.includes(TOKEN)); return true;
  });
});

test('aborted operations stop before network traffic and in-flight aborts are sanitized', async () => {
  const mock = new GitHub(); const controller = new AbortController(); controller.abort();
  await assert.rejects(() => publisher(mock).listProjects({ signal: controller.signal }), status(408));
  await assert.rejects(() => publisher(mock).publish(fields(), { signal: controller.signal }), status(408));
  assert.equal(mock.calls.length, 0);
  const cancel = new AbortController();
  const abortingFetch = async (_url, options) => {
    assert.equal(options.signal, cancel.signal); cancel.abort(); throw new Error(`Aborted secret: ${TOKEN}`);
  };
  await assert.rejects(() => createPublisher(TOKEN, abortingFetch).listProjects({ signal: cancel.signal }), error => {
    assert.equal(error.status, 408); assert.ok(!error.message.includes(TOKEN)); return true;
  });
});

test('if a concurrent change removes the anchor, publication stops without silently appending', async () => {
  const mock = new GitHub();
  mock.beforeUpdate = gh => gh.externalChange(state => { state.content.shift(); state.photos.shift(); });
  await assert.rejects(() => publisher(mock).publish(fields({ position: 'after:chair' })), status(409));
  assert.deepEqual(mock.state.content.map(p => p.id), ['bowl']); assert.equal(mock.updates.length, 0);
});

test('persistent genuine conflicts retry at most three times without forcing or duplicating', async () => {
  const mock = new GitHub();
  const conflict = gh => { gh.externalChange(state => { state.content[0].title += '!'; }); gh.beforeUpdate = conflict; };
  mock.beforeUpdate = conflict;
  await assert.rejects(() => publisher(mock).publish(fields()), status(409));
  assert.equal(mock.updates.length, 0);
  assert.equal(mock.calls.filter(c => c.route === '/git/refs/heads/main').length, 3);
  assert.equal(mock.calls.filter(c => c.route === '/git/blobs').length, 1);
  assert.deepEqual(mock.state.content.map(p => p.id), ['chair', 'bowl']);
});
