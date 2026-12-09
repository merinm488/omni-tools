import assert from 'node:assert/strict';
import test from 'node:test';
import handler from './session.mjs';

const request = (path, options) =>
  new Request('https://omni.example' + path, options);

test('anonymous session only exposes the Holm sign-in URL', async () => {
  const response = handler.fetch(request('/api/me'), {
    holm: {
      auth: {
        getMember: () => null,
        getLoginURL: (path) => {
          assert.equal(path, '/');
          return '/auth/login';
        }
      }
    }
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), { loginURL: '/auth/login' });
});

test('signed-in session exposes the Holm sign-out URL and avatar, but no other profile fields', async () => {
  const picture = 'https://omni.example/_holm/members/member-id/avatar?v=1';
  const response = handler.fetch(request('/api/me'), {
    holm: {
      auth: {
        getMember: () => ({ picture, email: 'member@example.test' }),
        getLogoutURL: () => '/auth/logout'
      }
    }
  });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), {
    logoutURL: '/auth/logout',
    picture
  });
});

test('session route is read-only', () => {
  const response = handler.fetch(request('/api/me', { method: 'POST' }), {});
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('Allow'), 'GET');
});

test('non-session requests stay with Holm static and SPA routing', () => {
  const original = request('/json/prettify');
  const response = new Response('spa content');
  assert.equal(
    handler.fetch(original, {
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
