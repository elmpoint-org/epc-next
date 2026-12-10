import { dateTS } from '@epc/date-ts';

import { useMounted } from '@/util/useMounted';

/** today as a dateTS value. the UTC day is used during SSR and hydration so the client render matches the server, then it switches to the local day on mount. */
export function useToday() {
  const mounted = useMounted();
  return mounted ? dateTS(new Date()) : dateTS(new Date(), false);
}
