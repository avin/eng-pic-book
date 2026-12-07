import { useEffect, useId, useRef } from "react";
import type { KeyboardEventHandler, ReactNode } from "react";
import { X } from "@phosphor-icons/react";

/** A modal <dialog>: closes on Esc, the close button, or a click on the backdrop. */
export function Modal({
  open,
  onClose,
  onKeyDown,
  title,
  headerContent,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
  title: ReactNode;
  headerContent?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // A press that started inside (or before the dialog opened) must not close it on release.
  const pressedOnBackdrop = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={className ? `modal ${className}` : "modal"}
      aria-labelledby={titleId}
      onClose={(event) => {
        // A queued close event can arrive after the dialog has reopened.
        if (!event.currentTarget.open) onClose();
      }}
      onKeyDown={onKeyDown}
      // A press on the backdrop lands on the dialog element itself.
      onPointerDown={(event) => { pressedOnBackdrop.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        if (pressedOnBackdrop.current && event.target === event.currentTarget) onClose();
        pressedOnBackdrop.current = false;
      }}
    >
      <div className="modal__body">
        <header className="modal__header">
          <h2 id={titleId} hidden={headerContent !== undefined}>{title}</h2>
          {headerContent}
          <button type="button" className="icon-button" onClick={onClose} aria-label="Закрыть">
            <X weight="bold" aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
