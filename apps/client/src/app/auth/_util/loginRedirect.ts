import { useUser } from '@/app/_ctx/user/context';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** sanitize a user-supplied redirect target to a safe internal path */
export function safeRedirectPath(to?: string | null, fallback = '/') {
  if (typeof to === 'string' && to.startsWith('/') && !to.startsWith('//'))
    return to;
  return fallback;
}

export function useLoginRedirect(redirectTo?: string, defaultValue?: string) {
  // once login trickles down, redirect to desired location
  const user = useUser();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace(safeRedirectPath(redirectTo ?? defaultValue));

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
}
