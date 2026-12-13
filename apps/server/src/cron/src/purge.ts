import { graph } from '##/db/graph.js';
import { graphql } from '##/db/lib/utilities.js';

export async function purgeCooldown() {
  await graph(
    graphql(`
      mutation UserCooldownPurge {
        userCooldownPurge {
          id
        }
      }
    `),
  );
}

export async function purgeCMSImages() {
  // collect every image id referenced by any page's content
  const referenced = new Set<string>();
  let after: string | undefined;

  do {
    const { data, errors } = await graph(
      graphql(`
        query CmsPagesPaginated($after: String, $limit: Int!) {
          cmsPagesPaginated(after: $after, limit: $limit) {
            items {
              content
            }
            nextCursor
          }
        }
      `),
      { after, limit: 10 },
    );
    if (errors || !data?.cmsPagesPaginated) {
      console.error(errors);
      return;
    }

    const { items, nextCursor } = data.cmsPagesPaginated;
    for (const page of items) {
      const matches = (page.content ?? '').matchAll(
        /\/cms\/image\/([0-9a-f\-]+)/g,
      );
      for (const m of matches) {
        referenced.add(m[1]);
      }
    }

    after = nextCursor ?? undefined;
  } while (after);

  const { data: d2, errors: e2 } = await graph(
    graphql(`
      query CmsImages {
        cmsImages {
          id
        }
      }
    `),
  );
  if (e2 || !d2?.cmsImages) {
    console.error(e2);
    return;
  }

  // find unused images
  const imagesToDelete = d2.cmsImages
    .filter((it) => !!it)
    .map((it) => it.id)
    .filter((id) => !referenced.has(id));

  // deletions are irreversible
  console.log(`${imagesToDelete.length} unused images to delete`);

  // delete images
  const { data } = await graph(
    graphql(`
      mutation CmsImageDeleteMultiple($ids: [ID!]!) {
        cmsImageDeleteMultiple(ids: $ids) {
          id
        }
      }
    `),
    { ids: imagesToDelete },
  );

  return data?.cmsImageDeleteMultiple;
}
