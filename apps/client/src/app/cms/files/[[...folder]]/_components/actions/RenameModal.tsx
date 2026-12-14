import { useEffect, useRef, useState, useTransition } from 'react';

import { Button, CloseButton, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';

import { graphAuth, graphql } from '@/query/graphql';

import { ModalFrame, ModalFrameFooter, FileModalProps } from '@/app/_components/_base/ModalFrame';
import FocusOnRender from '@/app/_components/_base/FocusOnRender';
import OverwriteWarning from '../OverwriteWarning';
import { FILE_OPERATION_RESULT, notifyFileErrors } from './errors';

const RENAME_FILE = graphql(
  `
    mutation CmsFileMove(
      $changes: [CMSFileMoveChanges!]!
      $overwrite: Boolean
    ) {
      cmsFileMove(changes: $changes, copy: false, overwrite: $overwrite) {
        ...FileOperationResult
      }
    }
  `,
  [FILE_OPERATION_RESULT],
);

export default function RenameModal(props: { path: string } & FileModalProps) {
  const { show, onHide, path, currentFolder } = props;
  const filename = path?.replace(currentFolder, '') ?? '';

  const [text, setText] = useState('');

  // on load
  useEffect(() => {
    if (!show) return;
    setText(filename);
    // eslint-disable-next-line react-hooks/immutability
    setWarning(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);
  const textboxRef = useRef<HTMLInputElement | null>(null);

  // conflicts warning
  const [warning, setWarning] = useState(false);

  const [isLoading, loading] = useTransition();
  function handleSubmit() {
    const newName = text.trim();
    if (!newName.length || newName.match('/'))
      return notifications.show({ color: 'red', message: 'Invalid file name' });
    if (newName === filename) return;

    loading(async () => {
      const { data, errors } = await graphAuth(RENAME_FILE, {
        changes: [
          {
            path: currentFolder + filename,
            newPath: currentFolder + newName,
          },
        ],
        overwrite: warning,
      });
      const result = data?.cmsFileMove?.[0];
      if (errors || !result) {
        console.log(errors?.[0].code ?? errors);
        notifications.show({
          color: 'red',
          message: 'An error occurred.',
        });
        return;
      }

      if (!result.ok) {
        // an existing file is only replaced once the user confirms
        if (result.error === 'FILE_EXISTS') return setWarning(true);
        notifyFileErrors([result], 'renamed');
        return;
      }

      onHide(true);
    });
  }

  return (
    <>
      <ModalFrame open={show} onClose={() => onHide()} title="Rename File">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-relaxed">
              Choose a new name for{' '}
              <em className="-my-0.5 rounded-md bg-slate-200 p-0.5 font-bold not-italic">
                {filename}
              </em>
              .
            </p>

            <TextInput
              placeholder="filename.jpg"
              aria-label="New filename"
              value={text}
              onChange={({ currentTarget: { value: v } }) => {
                setText(v);
                setWarning(false);
              }}
              rightSection={<CloseButton onClick={() => setText('')} />}
              ref={textboxRef}
            />
            <FocusOnRender el={textboxRef} select />

            {warning && (
              <OverwriteWarning>
                A file already exists with that name and will be overwritten.
              </OverwriteWarning>
            )}

            <ModalFrameFooter>
              <div className="flex flex-row justify-end">
                <Button type="submit" loading={isLoading}>
                  Rename
                </Button>
              </div>
            </ModalFrameFooter>
          </div>
        </form>
      </ModalFrame>
    </>
  );
}
