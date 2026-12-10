'use client';

import { dayjs } from '@epc/date-ts/dayjs';

import type { PagePropType } from '../page';
import { clx } from '@/util/classConcat';
import { Fragment, useMemo } from 'react';
import { useMounted } from '@/util/useMounted';

export default function PageStats({ page }: { page: PagePropType }) {
  const mounted = useMounted();
  const dateUpdated = useMemo(
    () => {
      const date = dayjs.unix(page.timestamp.updated);
      return (mounted ? date : date.utc()).format('MMM D, YYYY');
    },
    [mounted, page],
  );

  return (
    <>
      <div
        className={clx(
          'space-x-2 py-2 text-slate-500',
          /* em */ '[&_em]:not-italic [&_em]:text-dblack',
        )}
      >
        {(
          [
            // contributors list
            !!page.contributors.length && (
              <>
                <span>
                  <span>Written by </span>
                  {page.contributors
                    .filter((it) => it?.name?.length)
                    .map((it) => (
                      <Fragment key={it!.id}>
                        <em>{it!.name}</em>
                        <span className="last:hidden">, </span>
                      </Fragment>
                    ))}
                </span>
              </>
            ),
            // updated date
            !!dateUpdated.length && (
              <span>
                <span>Last updated </span>
                <em className="text-nowrap">
                  {dateUpdated}
                </em>
              </span>
            ),
          ] as React.ReactNode[]
        )
          .filter((it) => it)
          .map((it, i) => (
            <Fragment key={i}>
              {it}
              <span className="last:hidden">&bull;</span>
            </Fragment>
          ))}
      </div>
    </>
  );
}
