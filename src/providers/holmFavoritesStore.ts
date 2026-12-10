type MemberSession = {
  accountId: string;
  logoutURL: string;
  picture: string | null;
};
type Session = { loginURL: string } | MemberSession;
type Edit = { mode: 'edit'; path: string; saved: boolean };
const sessionChanged = 'holmFavoritesSessionChanged';
const initial = {
  session: null as Session | null,
  unavailable: false,
  signingOut: false,
  signOutError: false,
  busy: false,
  paths: null as string[] | null,
  error: null as string | null
};
const account = (session: Session | null) =>
  session && 'accountId' in session ? session : null;

export function createHolmFavoritesStore(validPaths: ReadonlySet<string>) {
  let state = initial;
  const listeners = new Set<() => void>();
  let identity: AbortController | undefined;
  let favorites: { controller: AbortController; write: boolean } | undefined;
  const update = (patch: Partial<typeof initial>) => {
    state = { ...state, ...patch };
    listeners.forEach((listen) => listen());
  };
  const abortFavorites = () => {
    favorites?.controller.abort();
    favorites = undefined;
  };

  function setSession(session: Session | null, unavailable = false) {
    const id = account(session)?.accountId;
    if (id !== account(state.session)?.accountId) {
      abortFavorites();
      update({
        session,
        unavailable,
        paths: null,
        busy: false,
        error: null
      });
    } else {
      update({ session, unavailable });
    }
    if (id) void request();
  }

  async function refreshSession() {
    if (state.signingOut || identity) return;
    const controller = new AbortController();
    identity = controller;
    try {
      const response = await fetch('/api/me', {
        signal: controller.signal,
        cache: 'no-store'
      });
      if (!response.ok) throw new Error('Session unavailable');
      const session: Session = await response.json();
      if (identity === controller) setSession(session);
    } catch {
      if (identity === controller) setSession(null, true);
    } finally {
      if (identity === controller) identity = undefined;
    }
  }

  function invalidateSession() {
    identity?.abort();
    identity = undefined;
    setSession(null);
    void refreshSession();
  }

  async function request(change?: Edit) {
    const member = account(state.session);
    if (
      !member ||
      state.signingOut ||
      favorites?.write ||
      (!change && favorites) ||
      (change && state.paths === null)
    )
      return;

    abortFavorites();
    const operation = { controller: new AbortController(), write: !!change };
    favorites = operation;
    if (change) update({ busy: true, error: null });
    const id = member.accountId;
    try {
      const headers = {
        'X-Omni-Account': id,
        ...(change && { 'Content-Type': 'application/json' })
      };
      const response = await fetch('/api/favorites', {
        method: change ? 'POST' : 'GET',
        headers,
        cache: 'no-store',
        signal: operation.controller.signal,
        ...(change && { body: JSON.stringify(change) })
      });
      if (favorites !== operation) return;
      if (response.status === 401 || response.status === 403) {
        invalidateSession();
        return;
      }
      if (!response.ok) throw new Error('Sync unavailable');
      const { paths }: { paths: string[] } = await response.json();
      if (favorites === operation) update({ paths, error: null });
    } catch {
      if (favorites === operation && (change || state.paths === null)) {
        update({
          error: change
            ? 'Could not save favorites. Please try again.'
            : 'Could not load account favorites.'
        });
      }
    } finally {
      if (favorites === operation) {
        favorites = undefined;
        if (change) update({ busy: false });
      }
    }
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      const restore = (event: PageTransitionEvent) => {
        if (event.persisted) invalidateSession();
      };
      const storageChanged = (event: StorageEvent) => {
        if (event.key === sessionChanged) invalidateSession();
      };
      void refreshSession();
      const resume = () => {
        if (!document.hidden) void refreshSession();
      };
      document.addEventListener('visibilitychange', resume);
      window.addEventListener('focus', refreshSession);
      window.addEventListener('pageshow', restore);
      window.addEventListener('storage', storageChanged);
      const poll = window.setInterval(() => {
        if (!document.hidden) void request();
      }, 10_000);
      return () => {
        identity?.abort();
        identity = undefined;
        abortFavorites();
        document.removeEventListener('visibilitychange', resume);
        window.removeEventListener('focus', refreshSession);
        window.removeEventListener('pageshow', restore);
        window.removeEventListener('storage', storageChanged);
        window.clearInterval(poll);
      };
    },
    toggle(path: string) {
      if (validPaths.has(path) && state.paths) {
        void request({
          mode: 'edit',
          path,
          saved: !state.paths.includes(path)
        });
      }
    },
    async signOut() {
      const member = account(state.session);
      if (!member || state.signingOut) return;
      abortFavorites();
      identity?.abort();
      identity = undefined;
      update({
        signingOut: true,
        signOutError: false,
        paths: null,
        busy: false,
        error: null
      });
      try {
        const response = await fetch(member.logoutURL, {
          method: 'POST',
          headers: { Accept: 'application/json' }
        });
        if (!response.ok) throw new Error('Sign-out failed');
        localStorage.setItem(sessionChanged, String(Date.now()));
        window.location.reload();
      } catch {
        update({ signingOut: false, signOutError: true });
        void refreshSession();
      }
    }
  };
}
