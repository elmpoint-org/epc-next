import { notifications } from '@mantine/notifications';

import { prettyErrorPlaceholder } from '@/util/prettyErrors';

type FileOperationResult = { path: string; ok: boolean; error: string | null };

/** notifies how many operations failed, naming the error when they all failed the same way */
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
      (codes.length === 1 ? ` ${prettyErrorPlaceholder(codes[0])}` : ''),
  });
}
