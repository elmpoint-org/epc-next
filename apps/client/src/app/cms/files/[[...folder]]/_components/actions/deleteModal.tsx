import { notifications } from '@mantine/notifications';

import { confirmModal } from '@/app/_components/_base/modals';
import { graphAuth, graphql } from '@/query/graphql';
import { notifyFileErrors } from './errors';

export async function confirmAndDelete(folder: string, files: string[]) {
  const yes = await confirmModal({
    color: 'red',
    title: <>Are you sure?</>,
    body: (
      <>
        Are you sure you want to <b>permanently delete</b> the selected items?
      </>
    ),
  });
  if (!yes) return false;
  const y2 = confirm('Are you really sure?');
  if (!y2) return false;

  const { data, errors } = await graphAuth(
    graphql(`
      mutation CmsFileDelete($paths: [String!]!) {
        cmsFileDelete(paths: $paths) {
          path
          ok
          error
        }
      }
    `),
    { paths: files },
  );
  const results = data?.cmsFileDelete;
  if (errors || !results) {
    console.log(errors?.[0].code ?? errors);
    notifications.show({ color: 'red', message: 'An error occurred.' });
    return false;
  }

  notifyFileErrors(results, 'deleted');
  // a folder delete can remove some contents before failing, so revalidate regardless
  return true;
}
