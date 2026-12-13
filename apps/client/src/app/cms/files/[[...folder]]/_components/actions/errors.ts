import { notifications } from '@mantine/notifications';

import { prettyError } from '@/util/prettyErrors';

type FileOperationResult = { path: string; ok: boolean; error: string | null };

const fileError = prettyError(
  {
    __DEFAULT: 'An error occurred.',
    SAME_PATH: 'Destination must be different than the file’s current path.',
  },
  (s) => `Error: ${s}`,
);

/** notif on file op errors -- how many operations failed + error name if they're all the same */
export function notifyFileErrors(results: FileOperationResult[], verb: string) {
  const failures = results.filter((it) => !it.ok);
  if (!failures.length) return;

  const codes = [...new Set(failures.map((it) => it.error))];
  const count = `${failures.length} item${failures.length === 1 ? '' : 's'}`;
  notifications.show({
    color: 'red',
    title: 'Error',
    message:
      `${count} couldn’t be ${verb}.` +
      (codes.length === 1 ? ` ${fileError(codes[0])}` : ''),
  });
}
