import { can } from './calc.js';
const key = user => `novagest.favorites.${user?.id ?? user?.username ?? 'none'}`;
export function favoritesFor(storage, user, routes) {
  if (!user) return [];
  try {
    const saved = JSON.parse(storage.getItem(key(user)) || '[]');
    if (!Array.isArray(saved)) return [];
    return [...new Set(saved)].filter(id => typeof id === 'string' && Object.hasOwn(routes, id) && !routes[id].hidden && (!routes[id].perm || can(user.role, routes[id].perm))).slice(0, 8);
  } catch { return []; }
}
export function toggleFavorite(storage, user, routes, id) {
  if (!user || !Object.hasOwn(routes, id) || routes[id].hidden || (routes[id].perm && !can(user.role, routes[id].perm))) return false;
  const saved = favoritesFor(storage, user, routes);
  const next = saved.includes(id) ? saved.filter(x => x !== id) : [...saved, id];
  if (next.length > 8) return false;
  try { storage.setItem(key(user), JSON.stringify(next)); return true; } catch { return false; }
}
