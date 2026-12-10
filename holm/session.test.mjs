import assert from 'node:assert/strict';
import test from 'node:test';
import { createHandler } from './session.mjs';
import { listToolPaths } from './tool-paths.mjs';

const paths = ['json/prettify', 'json/minify', 'string/join'];
const handler = createHandler(paths);
const request = (path, options) =>
  new Request('https://omni.example' + path, options);

function fakeNode() {
  const docs = new Map();
  let writes = 0;
  return {
    writes: () => writes,
    env(id) {
      const ds = {
        findOne: () => docs.get(id) ?? null,
        insert: (_, doc) => {
          writes++;
          docs.set(id, { ...doc, id: '1' });
        },
        update: (_, query, update) => {
          assert.equal(query.id, '1');
          writes++;
          docs.set(id, { ...update.$set, id: query.id });
        },
        transaction: (fn) => fn(ds)
      };
      return {
        holm: {
          auth: {
            getMember: () =>
              id
                ? { id, picture: '/auth/avatar', email: 'private@example.test' }
                : null,
            getLoginURL: (path) => '/auth/login?redirect=' + path,
            getLogoutURL: () => '/auth/logout'
          },
          app: { member: { ds } }
        }
      };
    }
  };
}

async function favorites(node, id, body, expected = id) {
  const headers = expected ? { 'X-Omni-Account': expected } : {};
  return handler.fetch(
    request(
      '/api/favorites',
      body === undefined
        ? { headers }
        : {
            headers: { ...headers, 'Content-Type': 'application/json' },
            method: 'POST',
            body: JSON.stringify(body)
          }
    ),
    node.env(id)
  );
}

const favoritesPaths = async (...args) =>
  (await (await favorites(...args)).json()).paths;

test('session lookup is private, read-only and does not create a sync record', async () => {
  const node = fakeNode();
  const guest = await handler.fetch(request('/api/me'), node.env());
  const member = await handler.fetch(request('/api/me'), node.env('a'));
  assert.equal(member.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await guest.json(), { loginURL: '/auth/login?redirect=/' });
  assert.deepEqual(await member.json(), {
    accountId: 'a',
    logoutURL: '/auth/logout',
    picture: '/auth/avatar'
  });
  assert.equal(
    (await handler.fetch(request('/api/me', { method: 'POST' }), node.env('a')))
      .status,
    405
  );
  assert.equal(
    (await favorites(node, 'a', { mode: 'edit', path: paths[0], saved: true }))
      .status,
    409
  );
  assert.equal(await favoritesPaths(node, 'a'), null);
  assert.equal(node.writes(), 0);
});

test('explicit opt-in preserves account favorites and member isolation', async () => {
  const node = fakeNode();
  assert.equal((await favorites(node, null)).status, 401);
  assert.deepEqual(
    await favoritesPaths(node, 'a', {
      mode: 'merge',
      paths: [paths[0], paths[0]]
    }),
    [paths[0]]
  );
  assert.deepEqual(await favoritesPaths(node, 'a', { mode: 'account' }), [
    paths[0]
  ]);
  assert.deepEqual(
    await favoritesPaths(node, 'a', { mode: 'merge', paths: [paths[1]] }),
    paths.slice(0, 2)
  );
  assert.equal((await favorites(node, 'b', undefined, 'a')).status, 403);
  assert.equal(
    (await favorites(node, 'b', { mode: 'account' }, 'a')).status,
    403
  );
  assert.equal(await favoritesPaths(node, 'b'), null);
  assert.equal(
    (await favorites(node, 'a', { mode: 'merge', paths: ['secret'] })).status,
    400
  );
  assert.equal(
    (await favorites(node, 'a', { mode: 'edit', path: 'secret', saved: true }))
      .status,
    400
  );
  assert.deepEqual(await favoritesPaths(node, 'a'), paths.slice(0, 2));
});

test('edits are idempotent, and editing one ID preserves other changes', async () => {
  const node = fakeNode();
  await favorites(node, 'a', { mode: 'merge', paths: [paths[0]] });
  await favorites(node, 'a', { mode: 'edit', path: paths[1], saved: true });
  await favorites(node, 'a', { mode: 'edit', path: paths[2], saved: true });
  await favorites(node, 'a', { mode: 'edit', path: paths[0], saved: false });
  await favorites(node, 'a', { mode: 'edit', path: paths[0], saved: false });
  assert.deepEqual(await favoritesPaths(node, 'a'), [paths[2], paths[1]]);
  assert.equal(node.writes(), 4);
});

test('non-session requests still go through Holm static/SPA routing', async () => {
  const original = request('/json/prettify');
  const response = new Response('spa content');
  assert.equal(
    await handler.fetch(original, {
      holm: {
        web: {
          fetch: (forwarded) => {
            assert.equal(forwarded, original);
            return response;
          }
        }
      }
    }),
    response
  );
});

test('the server build extracts actual slugs, including TSX tool metadata', async () => {
  const allowlist = await listToolPaths(
    new URL('../src/pages/tools/', import.meta.url)
  );
  assert(allowlist.includes('json/prettify'));
  assert(allowlist.includes('string/bcrypt'));
  assert(allowlist.includes('time/convert-unix-to-date'));
  assert(allowlist.includes('number/generic-calc/ohms-law'));
});
