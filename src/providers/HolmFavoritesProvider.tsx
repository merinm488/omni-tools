import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore
} from 'react';
import { useSnackbar } from 'notistack';
import { tools } from '../tools';
import { getBookmarkedToolPaths } from '../utils/bookmark';
import { SyncedBookmarks } from '../utils/useBookmarks';
import { createHolmFavoritesStore } from './holmFavoritesStore';

type Store = ReturnType<typeof createHolmFavoritesStore>;
const Context = createContext<Store | null>(null);

export function useHolmFavorites() {
  const store = useContext(Context);
  if (!store) throw new Error('Holm account menu requires its provider');
  return {
    store,
    state: useSyncExternalStore(store.subscribe, store.getSnapshot)
  };
}

export default function HolmFavoritesProvider({
  children
}: {
  children: ReactNode;
}) {
  const [store] = useState(() =>
    createHolmFavoritesStore(new Set(tools.map((tool) => tool.path)))
  );
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const { enqueueSnackbar } = useSnackbar();
  useEffect(() => store.start(), [store]);
  useEffect(() => {
    if (state.error) enqueueSnackbar(state.error, { variant: 'error' });
  }, [enqueueSnackbar, state.error]);

  const signedIn = state.session && 'accountId' in state.session;
  // Until the session is known, don't interpret a click as a local edit.
  const checkingSession = !state.session && !state.unavailable;
  const bookmarks =
    state.signingOut || checkingSession
      ? { paths: getBookmarkedToolPaths(), busy: true, toggle: store.toggle }
      : signedIn
        ? {
            paths: state.paths ?? [],
            busy: state.busy || state.paths === null,
            toggle: store.toggle
          }
        : null;
  return (
    <Context.Provider value={store}>
      <SyncedBookmarks.Provider value={bookmarks}>
        {children}
      </SyncedBookmarks.Provider>
    </Context.Provider>
  );
}
