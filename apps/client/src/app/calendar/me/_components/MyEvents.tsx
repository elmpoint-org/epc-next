'use client';

import { graphql } from '@/query/graphql';
import qs from 'qs';
import {
  CALENDAR_EVENT_FRAGMENT,
  EventType,
  InvalidateProvider,
} from '../../_components/Calendar';
import { useGraphQuery } from '@/query/query';
import { useUser } from '@/app/_ctx/user/context';
import { Popover, PopoverButton } from '@headlessui/react';
import EventPopup from '../../_components/EventPopup';
import { ReactNode, useMemo, useRef } from 'react';
import { dateFormat, dateTSObject } from '@epc/date-ts';
import { IconCalendarShare, IconLoader2 } from '@tabler/icons-react';
import { ActionIcon, Tooltip } from '@mantine/core';
import Link from 'next/link';
import ColorText from '@/app/_components/_base/ColorText';
import AddStayButton from '../../_components/AddStayButton';
import { UseQueryResult } from '@tanstack/react-query';
import { ResultOf } from 'gql.tada';
import { useToday } from '@/util/useToday';

const EVENTS_QUERY = graphql(
  `
    query StaysFromAuthor($authorId: String!) {
      staysFromAuthor(authorId: $authorId) {
        ...CalendarEvent
      }
    }
  `,
  [CALENDAR_EVENT_FRAGMENT],
);

export default function MyEventsContainer() {
  const user = useUser();
  const query = useGraphQuery(EVENTS_QUERY, { authorId: user?.id ?? '' });

  return (
    <>
      <InvalidateProvider cb={() => query.refetch()}>
        <div className="mx-auto flex max-w-screen-lg flex-col gap-4 p-6">
          {/* instructions */}
          <div className="my-4 flex flex-row gap-4">
            <p className="mt-0.5 flex-1">
              Your <ColorText>calendar reservations</ColorText> for this season
              are listed below. Click to view/edit reservation details.
            </p>

            <AddStayButton compactOnly />
          </div>

          {/* EVENTS LISTS */}

          <div className="grid grid-cols-[min-content_1fr_min-content] sm:px-4">
            {/* current */}
            <EventsList
              query={query} //
              filter="CURRENT"
              header={<>Now</>}
            />
            <hr className="col-span-full mt-6 border-slate-200 first:hidden sm:-mx-4" />

            {/* upcoming */}
            <EventsList
              query={query}
              filter="UPCOMING"
              header={<>Upcoming</>}
            />
            {/* past year */}
            <EventsList
              query={query}
              filter="PAST_YEAR"
              header={<>Previous stays this season</>}
            />
          </div>
        </div>
      </InvalidateProvider>
    </>
  );
}

export type EventsListFilterType = 'UPCOMING' | 'CURRENT' | 'PAST_YEAR';
function EventsList({
  query,
  filter,
  header,
}: {
  filter: EventsListFilterType;
  header?: ReactNode;
  query: UseQueryResult<ResultOf<typeof EVENTS_QUERY>>;
}) {
  const today = useToday();
  const currentYear = useRef(dateTSObject(today).year());
  const events = useMemo(
    () =>
      query.data?.staysFromAuthor
        // eslint-disable-next-line react-hooks/refs
        .filter((ev) => {
          if (filter === 'UPCOMING') return ev.dateStart > today;
          if (filter === 'CURRENT')
            return ev.dateStart <= today && ev.dateEnd >= today;
          if (filter === 'PAST_YEAR')
            return (
              ev.dateEnd < today &&
              dateTSObject(ev.dateStart).year() === currentYear.current
            );
        })
        .sort((a, b) => a.dateStart - b.dateStart),
    [filter, query.data?.staysFromAuthor, today],
  );

  if (filter === 'CURRENT' && !events?.length) return null;

  return (
    <>
      {!!header && (
        <div className="col-span-full mb-4 mt-6 flex flex-row items-center first:mt-0 [&:nth-child(2)]:mt-0">
          {/* name */}
          <h3 className="">{header}</h3>

          {/* loader */}
          {query.isFetching && !query.isPending && (
            <div className="ml-2 flex flex-row items-center justify-center">
              <IconLoader2 className="size-4 animate-spin text-slate-400" />
            </div>
          )}
        </div>
      )}

      {/* events list */}
      <div
        className="col-span-full grid grid-cols-subgrid divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 text-sm/6 data-[n]:border-transparent"
        data-n={(!query.isPending && !events?.length) || null}
      >
        {events?.map((event) => (
          <EventButton key={event.id} event={event} />
        ))}

        {/* skeleton */}
        {query.isPending &&
          Array(3)
            .fill(0)
            .map((_, i) => <EventButton key={i} />)}

        {/* no reservations message */}
        {!query.isFetching && (
          <div className="col-span-full hidden flex-col items-center text-sm italic text-slate-600 first:flex">
            none found
          </div>
        )}
      </div>
    </>
  );
}

function EventButton({ event }: { event?: EventType }) {
  // get formatted dates, including the year only if needed
  const formattedDates = useMemo(() => {
    if (!event) return null;
    const de = dateTSObject(event.dateEnd);
    const withYear = de.year() !== new Date().getFullYear();
    const formats = withYear
      ? ['MMM D, YYYY', 'MMM D, YYYY']
      : ['ddd, MMM D', 'ddd, MMM D'];
    return [
      dateFormat(event.dateStart, formats[0]),
      dateFormat(event.dateEnd, formats[1]),
    ] as const;
  }, [event]);

  return (
    <Popover className="col-span-full grid grid-cols-subgrid">
      <PopoverButton
        className="col-span-full flex grid-cols-subgrid flex-row items-center gap-2 px-8 py-4 hover:bg-slate-200/25 focus:bg-slate-200/50 focus:outline-none sm:grid"
        disabled={!event}
      >
        <div
          className="col-span-2 flex flex-1 grid-cols-subgrid flex-col gap-2 truncate text-left data-[s]:py-0.5 sm:grid sm:items-center sm:gap-12"
          data-s={!event || null}
        >
          {/* dates */}
          <div className="flex flex-row items-center gap-2 text-nowrap text-xs text-slate-600 sm:text-sm">
            {event ? (
              <>
                <div>{formattedDates?.[0]}</div>
                <span className="text-slate-400">&ndash;</span>
                <div>{formattedDates?.[1]}</div>
              </>
            ) : (
              // skeleton
              <div className=" h-3 w-40 animate-pulse rounded-full bg-slate-200 sm:h-4" />
            )}
          </div>

          {/* event title */}
          {event ? (
            <>
              <div className="truncate">{event.title}</div>
            </>
          ) : (
            // skeleton
            <div className="my-1 mr-4 h-4 max-w-72 animate-pulse rounded-full bg-slate-200 text-sm sm:my-0" />
          )}
        </div>

        {/* show in calendar button */}
        {event ? (
          <Tooltip label="Show in calendar">
            <ActionIcon
              aria-label="Show in calendar"
              component={Link}
              href={`/calendar?${qs.stringify({
                view: 'TIMELINE',
                date: event.dateStart,
              })}`}
              variant="subtle"
              color="slate"
              size="sm"
              className="-mr-2"
            >
              <IconCalendarShare stroke={1.5} />
            </ActionIcon>
          </Tooltip>
        ) : (
          // skeleton
          <div className="-mr-2 size-6 animate-pulse rounded-md bg-slate-200" />
        )}
      </PopoverButton>
      {event && <EventPopup event={event} to="bottom start" />}
    </Popover>
  );
}
