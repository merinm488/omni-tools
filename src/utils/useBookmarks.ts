import { createContext, useContext, useState } from 'react';
import { getBookmarkedToolPaths, toggleBookmarked } from './bookmark';

type Bookmarks = {
  paths: string[];
  busy: boolean;
  toggle: (path: string) => void;
};

export const SyncedBookmarks = createContext<Bookmarks | null>(null);

export function useBookmarks(): Bookmarks {
  const synced = useContext(SyncedBookmarks);
  const [paths, setPaths] = useState(getBookmarkedToolPaths);
  return (
    synced ?? {
      paths,
      busy: false,
      toggle(path: string) {
        toggleBookmarked(path);
        setPaths(getBookmarkedToolPaths());
      }
    }
  );
}
