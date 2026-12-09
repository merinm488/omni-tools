export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api/me') return env.holm.web.fetch(request);

    const headers = { 'Cache-Control': 'no-store' };
    if (request.method !== 'GET') {
      return new Response(null, {
        status: 405,
        headers: { ...headers, Allow: 'GET' }
      });
    }

    const { auth } = env.holm;
    const member = auth.getMember();
    const session = member
      ? { logoutURL: auth.getLogoutURL(), picture: member.picture || null }
      : { loginURL: auth.getLoginURL('/') };
    return Response.json(session, { headers });
  }
};
