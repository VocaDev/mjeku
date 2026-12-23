import { DataError, fold, type ActionResult, type Favorite, type FavoriteKind } from './data-contract';

export function createPersonalLists(onChange: () => void) {
  let favorites: Favorite[] = [];
  let searches: string[] = [];

  function removeFavorite(kind: FavoriteKind, targetId: string) {
    favorites = favorites.filter((item) => item.kind !== kind || item.targetId !== targetId);
  }

  return {
    listFavorites: () => favorites.slice(),
    removeFavorite,
    setFavorite(kind: FavoriteKind, targetId: string, on: boolean): ActionResult {
      if (!targetId) return 'not-allowed';
      if (!on) removeFavorite(kind, targetId);
      else if (!favorites.some((item) => item.kind === kind && item.targetId === targetId)) {
        favorites = [{ kind, targetId, createdAt: Date.now() }, ...favorites];
      }
      onChange();
      return 'ok';
    },
    listRecentSearches: () => searches.slice(),
    addRecentSearch(query: string): ActionResult {
      const clean = query.trim();
      if (!clean) return 'not-allowed';
      if ([...clean].length > 160) throw new DataError('unknown');
      const key = fold(clean);
      searches = [clean, ...searches.filter((item) => fold(item) !== key)].slice(0, 10);
      onChange();
      return 'ok';
    },
    clearRecentSearches() {
      searches = [];
      onChange();
    },
  };
}
