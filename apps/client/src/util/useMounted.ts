import { useEffect, useState } from 'react';

/** false during SSR and hydration, true after mount.
 * lets a component render a value that matches the server first, then switch to a client-only value. */
export function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  return mounted;
}
