import mime from 'mime';

import { DEFAULT_MAX_FILES_LIST_LIMIT } from '##/CONSTANTS.js';
import type { CmsFileModule as M } from './__types/module-types';
import type { ResolverContext } from '##/db/graph.js';

import {
  err,
  getTypedScopeFunctions,
  handle as h,
  loggedIn,
} from '##/db/lib/utilities.js';

import { BUCKET } from '##/s3/files.js';
import { s3 } from '##/s3/index.js';

const { scoped, scopeDiff } = getTypedScopeFunctions<ResolverContext>();

/** the content type stored for files with an unknown extension */
const DEFAULT_CONTENT_TYPE = 'application/octet-stream';

export const getCmsFiles = h<M.QueryResolvers['cmsFiles']>(
  loggedIn(),
  async ({ args: { root, startAfter, max, recursive } }) => {
    validateFolderPath(root ?? '');

    // get files list
    const resp = await s3
      .listFiles(BUCKET, root ?? undefined, {
        max: max ?? DEFAULT_MAX_FILES_LIST_LIMIT,
        start: startAfter ?? undefined,
        flat: recursive ?? false,
      })
      .catch((e) => {
        throw err('S3_ERROR', undefined, e);
      });

    // files list also includes folder markers - remove them
    const files = (resp.data ?? []).filter((it) => !it.path.endsWith('/'));

    return {
      files,
      folders: resp.folders ?? [],
      isComplete: resp.isComplete,
    };
  }
);

export const getCmsFilePresign = h<M.QueryResolvers['cmsFilePresign']>(
  loggedIn(),
  async ({ args: { path } }) => {
    validateFilePath(path);
    return s3.getSignedUrl({ bucket: BUCKET, path });
  }
);

export const cmsFileUpload = h<M.MutationResolvers['cmsFileUpload']>(
  scoped('ADMIN', 'EDIT'),
  async ({ args: { fileName, root } }) => {
    validateFolderPath(root);

    // generate filepath
    const name = fileName.trim().match(/([^\/]*\.[^\.]+)$/)?.[1];
    if (!name?.length) throw err('BAD_FILENAME');
    const contentType = mime.getType(name) ?? DEFAULT_CONTENT_TYPE;
    const path = root + name;
    validateFilePath(path);

    // presign upload url
    const fp = { bucket: BUCKET, path };
    const { data, error } = await s3.getUploadUrl({ ...fp, contentType });
    if (error || !data) throw err('PRESIGN_FAILED');

    // create folder if it doesn't already exist
    const folder_exists = await s3
      .doesFileExist({
        bucket: BUCKET,
        path: root,
      })
      .catch(() => null);
    if (folder_exists === false) await s3.createFolder(BUCKET, root);

    return { uri: s3.getUri(fp), url: data, contentType };
  }
);

export const cmsFileCreateFolder = h<
  M.MutationResolvers['cmsFileCreateFolder']
>(
  scoped('ADMIN', 'EDIT'), //
  async ({ args: { root } }) => {
    validateFolderPath(root);
    if (!root.length) return true; // "creates" the root folder

    await s3.createFolder(BUCKET, root).catch((e) => {
      throw err('S3_ERROR', undefined, e);
    });

    return true;
  }
);

export const cmsFileMove = h<M.MutationResolvers['cmsFileMove']>(
  scoped('ADMIN', 'EDIT'),
  async ({ args: { changes, copy, overwrite } }) => {
    return Promise.all(
      changes.map(async ({ path, newPath }) => {
        try {
          // base input validation
          validateFilePath(path);
          validateFilePath(newPath);

          // cant move to same location
          if (path === newPath) return { path, ok: false, error: 'SAME_PATH' };

          // need confirmation to overwrite
          if (overwrite !== true) {
            const exists = await s3.doesFileExist({
              bucket: BUCKET,
              path: newPath,
            });
            if (exists) return { path, ok: false, error: 'FILE_EXISTS' };
          }

          // run move op
          await s3.moveFile({
            bucket: BUCKET,
            path,
            newPath,
            deleteOld: copy !== undefined ? !copy : true,
          });
          return { path, ok: true, error: null };
        } catch (e) {
          return failure(path, e);
        }
      })
    );
  }
);

export const cmsFileDelete = h<M.MutationResolvers['cmsFileDelete']>(
  scoped('ADMIN', 'EDIT'),
  async ({ args: { paths } }) => {
    return Promise.all(
      paths.map(async (rawPath) => {
        const path = rawPath.trim();

        try {
          if (path.endsWith('/')) {
            // folder delete
            validateFolderPath(path);
            const { errors } = await s3.deleteFolder({ bucket: BUCKET, path });
            if (errors.length)
              throw err('FAILED_ITEMS', JSON.stringify(errors));
          } else {
            // file delete
            validateFilePath(path);
            await s3.deleteFile({ bucket: BUCKET, path });
          }

          return { path, ok: true, error: null };
        } catch (e) {
          return failure(path, e);
        }
      })
    );
  }
);

export const getCmsFilePresignedURL = h<M.CMSFileResolvers['presignedURL']>(
  async ({ parent: { path } }) => {
    return s3.getSignedUrl({ bucket: BUCKET, path });
  },
);

/** validates the segments shared by file and folder paths */
function validatePathSegments(path: string) {
  const segments = path.replace(/\/$/, '').split('/');
  if (segments.some((it) => !it.length)) throw err('EMPTY_PATH_SEGMENT');
  if (segments.some((it) => it === '.' || it === '..'))
    throw err('BAD_PATH_SEGMENT');
}

/** validates a folder path. an empty path is the bucket root. */
function validateFolderPath(path: string) {
  if (!path.length) return;
  if (!path.match(/^\w/)) throw err('BAD_FOLDER_NAME');
  if (!path.match(/\/$/)) throw err('ROOT_FOLDER_MISSING_TRAILING_SLASH');
  validatePathSegments(path);
}

/** validates a file path, including its filename. */
function validateFilePath(path: string) {
  if (!path.length) throw err('EMPTY_PATH');
  if (path.match(/\/$/)) throw err('FILE_PATH_TRAILING_SLASH');
  validatePathSegments(path);
}

/** formats a failed per-item operation result from a thrown error */
function failure(path: string, e: unknown): M.CMSFileOperationResult {
  const code = (e as { extensions?: { code?: unknown } })?.extensions?.code;
  if (typeof code !== 'string') console.log(e);
  return {
    path,
    ok: false,
    error: typeof code === 'string' ? code : 'S3_ERROR',
  };
}
