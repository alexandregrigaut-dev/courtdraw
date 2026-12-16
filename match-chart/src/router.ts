import { useEffect, useState } from 'react';

/** Hash routing: works on any static host with no rewrite rules. */
export type Route =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'live' }
  | { name: 'match'; id: string }
  | { name: 'help' };

export function parse(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const m = path.match(/^\/match\/([\w-]+)$/);
  if (m) return { name: 'match', id: m[1] };
  if (path === '/new') return { name: 'new' };
  if (path === '/live') return { name: 'live' };
  if (path === '/help') return { name: 'help' };
  return { name: 'home' };
}

export function go(path: string, replace = false) {
  if (replace) history.replaceState(null, '', `#${path}`);
  else location.hash = path;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
