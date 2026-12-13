'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { notifications } from '@mantine/notifications';

import { getGQLError, graphAuth, graphql } from '@/query/graphql';
import { queryClient, useGraphQuery } from '@/query/query';
import { ResultOf, VariablesOf } from '@graphql-typed-document-node/core';

import { SkeletonProvider } from '@/app/_ctx/skeleton/context';
import { SelectedFns, useSelectedFiles } from '../_ctx/selectedFiles';
import FilesPathBar from './FilesPathBar';
import FilesList from './FilesList';
import { encodePath } from '@/util/paths';
import { useLoading } from '@/util/useLoading';
import { Inside } from '@/util/inferTypes';
import { TadaDocumentNode } from 'gql.tada';

const GET_CMS_FILES = graphql(`
  query Files($root: String, $startAfter: String) {
    cmsFiles(root: $root, startAfter: $startAfter, recursive: false) {
      files {
        path
        lastModified
        size
      }
      folders
      isComplete
    }
  }
`);
type FilesPage = NonNullable<ResultOf<typeof GET_CMS_FILES>['cmsFiles']>;
type FilesType = FilesPage['files'];
type FoldersType = FilesPage['folders'];

const DEBOUNCE_MS = 200;
const INVALID_PATH = '////';

export default function FileManager({ folder }: { folder: string }) {
  const router = useRouter();

  // parse folder name (debounced)
  const [folderParsed, setFolderParsed] = useState(INVALID_PATH);
  const isUnfetched = folderParsed === INVALID_PATH;
  useEffect(() => {
    const tm = setTimeout(() => {
      let f = folder.trim();
      f = f.length && f.at(-1) !== '/' ? f + '/' : f;
      if (f.at(0) === '/') f = f.slice(1);
      setFolderParsed(f);
    }, DEBOUNCE_MS);
    return () => clearTimeout(tm);
  }, [folder]);
  // set new folder value
  function setFolder(p: string) {
    router.push('/cms/files/' + encodePath(p));
  }

  // db query
  const QUERY = [
    GET_CMS_FILES,
    { root: folderParsed },
  ] satisfies [TadaDocumentNode, VariablesOf<typeof GET_CMS_FILES>];
  const query = useGraphQuery(...QUERY, {
    retry(_, error) {
      const a = getGQLError(error);
      if (a?.length) return false;
      return true;
    },
  });
  const firstPage = query.data?.cmsFiles;

  // pages after the first, tagged with their folder so navigating away discards them
  const [extraPages, setExtraPages] = useState<{
    root: string;
    pages: FilesPage[];
  }>({ root: folderParsed, pages: [] });
  const morePages = extraPages.root === folderParsed ? extraPages.pages : [];

  const pages = firstPage ? [firstPage, ...morePages] : [];
  const files = firstPage ? pages.flatMap((p) => p.files) : undefined;
  const folders = firstPage ? pages.flatMap((p) => p.folders) : undefined;

  // pagination
  const lastPage = pages.at(-1);
  const startAfter = lastPage ? getPageCursor(lastPage) : '';
  const isComplete = !startAfter || !!lastPage?.isComplete;

  const [isLoadingMore, loading] = useLoading();
  function loadMore() {
    if (isLoadingMore || !startAfter) return;
    const root = folderParsed;
    loading(async () => {
      const { data, errors } = await graphAuth(GET_CMS_FILES, {
        root,
        startAfter,
      });
      const page = data?.cmsFiles;
      if (errors || !page) {
        console.log(errors?.[0].code ?? errors);
        notifications.show({ color: 'red', message: 'An error occurred.' });
        return;
      }
      setExtraPages((prev) => ({
        root,
        pages: prev.root === root ? [...prev.pages, page] : [page],
      }));
    });
  }

  function revalidate() {
    setExtraPages({ root: folderParsed, pages: [] });
    queryClient.invalidateQueries({
      queryKey: QUERY,
    });
  }

  // selected files
  const selectFns = useSelectedFiles(files, folders);

  const fileManagerProps: FileManagerProps = {
    folder,
    setFolder,
    files,
    folders,
    folderParsed,
    select: selectFns,
    revalidate,
    listState: {
      newLoad: query.isFetching || isUnfetched,
      hasError: query.isError,
      isComplete,
      isLoadingMore,
      onLoadMore: loadMore,
    },
  };

  return (
    <>
      <SkeletonProvider ready={!query.isPlaceholderData}>
        <div className="space-y-4 sm:p-4">
          {/* breadcrumbs bar */}
          <FilesPathBar {...fileManagerProps} />

          {/* main files list */}
          <FilesList {...fileManagerProps} />
        </div>
      </SkeletonProvider>
    </>
  );
}

/** the last key in a page, to be used as the next page's startAfter */
function getPageCursor(page: FilesPage) {
  const lastFile = page.files.at(-1)?.path ?? '';
  const lastFolder = page.folders.at(-1) ?? '';
  return compareKeys(lastFile, lastFolder) > 0 ? lastFile : lastFolder;
}

/** compares s3 keys the way s3 orders them, by utf-8 bytes */
function compareKeys(a: string, b: string) {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const shared = Math.min(aBytes.length, bBytes.length);
  for (let i = 0; i < shared; i++)
    if (aBytes[i] !== bBytes[i]) return aBytes[i] - bBytes[i];
  return aBytes.length - bBytes.length;
}

export type FileManagerProps = {
  folder: string;
  folderParsed: string;
  setFolder: (s: string) => void;
  files: FilesType | undefined;
  folders: FoldersType | undefined;
  select: SelectedFns;
  revalidate: () => void;
  listState: {
    newLoad: boolean;
    hasError: boolean;
    isComplete: boolean;
    isLoadingMore: boolean;
    onLoadMore: () => void;
  };
};

export type FolderItem = { type: 'folder'; path: string };
export type FileItem = { type: 'file' } & Inside<FilesType>;
export type ListItem = FolderItem | FileItem;
