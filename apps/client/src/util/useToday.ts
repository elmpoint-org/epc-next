import { useEffect, useState } from 'react';

import { dateTS } from '@epc/date-ts';

/** today as a dateTS value, recomputed on mount so the server-side (UTC) value doesn't stick */
export function useToday() {
  const [today, setToday] = useState(() => dateTS(new Date()));
  useEffect(() => {
    setToday(dateTS(new Date()));
  }, []);
  return today;
}
