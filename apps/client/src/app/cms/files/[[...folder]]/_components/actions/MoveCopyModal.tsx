import { useEffect, useMemo, useRef, useState, useTransition } from 'react';

import { Button, CloseButton, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';

import { graphAuth, graphql } from '@/query/graphql';
import { VariablesOf } from '@graphql-typed-document-node/core';

import { ModalFrame, ModalFrameFooter, FileModalProps } from '@/app/_components/_base/ModalFrame';
import FocusOnRender from '@/app/_components/_base/FocusOnRender';
import OverwriteWarning from '../OverwriteWarning';
import { FILE_OPERATION_RESULT, notifyFileErrors } from './errors';

const MOVE_FILES = graphql(
  `
    mutation CmsFileMove(
      $changes: [CMSFileMoveChanges!]!
      $copy: Boolean
      $overwrite: Boolean
      $root: String!
    ) {
      cmsFileMove(changes: $changes, copy: $copy, overwrite: $overwrite) {
        ...FileOperationResult
      }
      cmsFileCreateFolder(root: $root)
    }
  `,
  [FILE_OPERATION_RESULT],
);

type MoveChange = VariablesOf<typeof MOVE_FILES>['changes'][number];

export default function MoveCopyModal(
  props: { selected: string[] } & FileModalProps,
) {
  const { show, onHide, currentFolder, selected } = props;

  const filenames = selected.map((path) =>
    path.startsWith(currentFolder) ? path.slice(currentFolder.length) : path,
  );

  const [text, setText] = useState('');
  const textboxRef = useRef<HTMLInputElement | null>(null);

  // failed changes waiting on an overwrite confirmation
  const [confirmNeeded, setConfirmNeeded] = useState<{
    changes: MoveChange[];
    copy: boolean;
  } | null>(null);

  // show folder on load
  useEffect(() => {
    if (!show) return;
    setText('/' + currentFolder);
    setConfirmNeeded(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  // parse folder
  const parsed = useMemo(() => {
    let f = text.trim();
    f = f.length && f.at(-1) !== '/' ? f + '/' : f;
    if (f.at(0) === '/') f = f.slice(1);
    return f;
  }, [text]);

  // submit
  const [isLoading, loading] = useTransition();
  function handleSubmit(shouldCopy: boolean) {
    loading(async () => {
      const changes =
        confirmNeeded?.changes ??
        filenames.map<MoveChange>((name, i) => ({
          path: selected[i],
          newPath: parsed + name,
        }));
      const copy = confirmNeeded?.copy ?? shouldCopy;

      const { data, errors } = await graphAuth(MOVE_FILES, {
        changes,
        copy,
        overwrite: !!confirmNeeded,
        root: parsed,
      });
      if (errors || !data?.cmsFileMove) {
        console.log(errors?.[0].code ?? errors);
        notifications.show({ color: 'red', message: 'An error occurred.' });
        return;
      }

      const results = data.cmsFileMove;
      const conflicts = results.flatMap((result, i) =>
        result.error === 'FILE_EXISTS' ? [changes[i]] : [],
      );
      notifyFileErrors(
        results.filter((result) => result.error !== 'FILE_EXISTS'),
        copy ? 'copied' : 'moved',
      );

      // existing files are only replaced once the user confirms
      if (conflicts.length) {
        setConfirmNeeded({ changes: conflicts, copy });
        return;
      }

      onHide(true);
    });
  }

  return (
    <>
      <ModalFrame open={show} onClose={() => onHide()} title="Move/Copy Files">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(true);
          }}
        >
          <div className="flex flex-col gap-4">
            {/* instructions */}
            <p className="text-sm leading-relaxed">
              <span>Choose the directory where you want to move or copy </span>
              <b>{filenames.length}</b>
              {` item${filenames.length !== 1 ? 's' : ''}`}.
            </p>

            <TextInput
              placeholder="new/folder/path/"
              aria-label="New folder path"
              ref={textboxRef}
              value={text}
              onChange={({ currentTarget: { value: v } }) => setText(v)}
              rightSection={<CloseButton onClick={() => setText('')} />}
              disabled={!!confirmNeeded}
            />
            <FocusOnRender el={textboxRef} />

            {/* overwrite warning */}
            {confirmNeeded && <OverwriteWarning />}

            {/* footer */}
            <ModalFrameFooter>
              <div className="flex flex-row-reverse justify-start gap-2">
                <Button type="submit" loading={isLoading}>
                  Copy
                </Button>
                <Button
                  variant="outline"
                  disabled={isLoading}
                  onClick={() => handleSubmit(false)}
                >
                  Move
                </Button>
              </div>
            </ModalFrameFooter>
          </div>
        </form>
      </ModalFrame>
    </>
  );
}
