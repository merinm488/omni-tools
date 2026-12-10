const collection = 'favorites';
const headers = { 'Cache-Control': 'no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers });
const methodNotAllowed = (allow) =>
  new Response(null, { status: 405, headers: { ...headers, Allow: allow } });

export function createHandler(toolPaths) {
  const allowed = new Set(toolPaths);
  const validPath = (path) => typeof path === 'string' && allowed.has(path);
  const readPaths = (doc) => doc.paths.filter(validPath);

  return {
    async fetch(request, env) {
      const { pathname } = new URL(request.url);
      if (pathname !== '/api/me' && pathname !== '/api/favorites') {
        return env.holm.web.fetch(request);
      }
      const { auth } = env.holm;
      if (pathname === '/api/me') {
        if (request.method !== 'GET') return methodNotAllowed('GET');
        const member = auth.getMember();
        return json(
          member
            ? {
                accountId: member.id,
                logoutURL: auth.getLogoutURL(),
                picture: member.picture || null
              }
            : { loginURL: auth.getLoginURL('/') }
        );
      }

      if (request.method !== 'GET' && request.method !== 'POST') {
        return methodNotAllowed('GET, POST');
      }
      const member = auth.getMember();
      if (!member) return json({ error: 'Sign-in required' }, 401);
      // The header is only a consistency check. Holm's cookie chooses the storage scope.
      if (request.headers.get('X-Omni-Account') !== member.id) {
        return json({ error: 'Account changed' }, 403);
      }

      if (request.method === 'GET') {
        const doc = env.holm.app.member.ds.findOne(collection, {});
        return json({ paths: doc ? readPaths(doc) : [] });
      }
      if (
        request.headers.get('Content-Type')?.split(';')[0] !==
        'application/json'
      ) {
        return json({ error: 'Expected JSON' }, 415);
      }
      const body = await request.text();
      if (body.length > 16_384)
        return json({ error: 'Request too large' }, 413);
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        return json({ error: 'Invalid JSON' }, 400);
      }
      if (
        input?.mode !== 'edit' ||
        !validPath(input.path) ||
        typeof input.saved !== 'boolean'
      ) {
        return json({ error: 'Invalid favorites request' }, 400);
      }

      const paths = env.holm.app.member.ds.transaction((tx) => {
        const doc = tx.findOne(collection, {});
        const previous = doc ? readPaths(doc) : [];
        if (previous.includes(input.path) === input.saved) return previous;
        const next = input.saved
          ? [input.path, ...previous]
          : previous.filter((path) => path !== input.path);
        if (doc)
          tx.update(collection, { id: doc.id }, { $set: { paths: next } });
        else tx.insert(collection, { paths: next });
        return next;
      });
      return json({ paths });
    }
  };
}
