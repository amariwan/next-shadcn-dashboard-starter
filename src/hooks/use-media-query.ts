import { useSyncExternalStore } from 'react';

function subscribe(callback: () => void) {
  const mql = window.matchMedia('(max-width: 768px)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

function getSnapshot() {
  return window.matchMedia('(max-width: 768px)').matches;
}

function getServerSnapshot() {
  return false;
}

export function useMediaQuery() {
  const isOpen = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { isOpen };
}
