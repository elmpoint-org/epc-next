import { Button } from '@mantine/core';
import { IconLoader2 } from '@tabler/icons-react';

import { useSkeleton } from '@/app/_ctx/skeleton/context';

import {
  FileItem,
  FileManagerProps,
  FolderItem,
  ListItem,
} from './FileManager';
import FilesListItem from './FilesListItem';
import SelectionActions from './SelectionActions';

export default function FilesList(props: FileManagerProps) {
  const { files, folders, listState } = props;
  const { newLoad, hasError, isComplete, isLoadingMore, onLoadMore } =
    listState;
  const isSkeleton = useSkeleton();
  const isEmpty = !files?.length && !folders?.length;

  const items: ListItem[] = [
    ...(folders ?? []).map((path): FolderItem => ({ type: 'folder', path })),
    ...(files ?? []).map((f): FileItem => ({ type: 'file', ...f })),
  ];

  return (
    <>
      <div className="flex flex-col gap-2 rounded-lg bg-slate-200 p-4">
        {/* selection actions */}
        <SelectionActions
          totalFiles={(files?.length ?? 0) + (folders?.length ?? 0)}
          {...props}
        />

        {/* files list */}
        <div className="flex flex-col">
          {items.map((item) => (
            <FilesListItem key={item.path} item={item} {...props} />
          ))}

          {/* SKELETON */}
          {isSkeleton &&
            Array(3)
              .fill(0)
              .map((_, i) => (
                <div className="py-1" key={i}>
                  <div
                    className="flex h-10 animate-pulse flex-row justify-between rounded-md bg-dwhite px-4 py-1"
                    style={{ opacity: 1 - 0.1 * i }}
                  />
                </div>
              ))}

          {/* new folder loader */}
          {!isSkeleton && isEmpty && newLoad && (
            <div className="my-4 flex flex-row justify-center">
              <div className="animate-spin text-dgreen">
                <IconLoader2 className="size-8" />
              </div>
            </div>
          )}

          {/* load error */}
          {!isSkeleton && hasError && (
            <div className="px-4 py-2 text-sm italic text-red-800">
              this folder couldn’t be loaded.
            </div>
          )}

          {/* no files message */}
          {!isSkeleton && !newLoad && !hasError && isEmpty && (
            <div className="px-4 py-2 text-sm italic text-slate-600">
              no files
            </div>
          )}

          {/* load more */}
          {!isComplete && (
            <div className="flex flex-row justify-center pt-2">
              <Button
                variant="subtle"
                size="compact-sm"
                loading={isLoadingMore}
                onClick={onLoadMore}
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
