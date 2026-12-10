'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { IconLoader2 } from '@tabler/icons-react';

import { safeRedirectPath } from '../../_util/loginRedirect';

/** soft-redirect already-logged-in users away from the login page */
export default function LoggedInRedirect({ to }: { to?: string }) {
  const router = useRouter();
  useEffect(() => {
    const tm = setTimeout(
      () => router.push(safeRedirectPath(to, '/account')),
      1,
    );
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="relative flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center gap-2">
          <div className="size-16 rounded-full p-2 text-dgreen">
            <IconLoader2 className="size-full animate-spin" stroke={1.5} />
          </div>
          <p className="text-center text-lg font-black text-slate-500">
            Redirecting...
          </p>
        </div>
      </div>
    </>
  );
}
