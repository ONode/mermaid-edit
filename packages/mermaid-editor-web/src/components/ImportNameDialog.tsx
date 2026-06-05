import { useEffect, useId, useRef } from 'react';

export type ImportNameDialogProps = {
  open: boolean;
  nameDraft: string;
  onNameDraftChange: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ImportNameDialog({
  open,
  nameDraft,
  onNameDraftChange,
  onConfirm,
  onCancel,
}: ImportNameDialogProps) {
  const titleId = useId();
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canConfirm = nameDraft.trim().length > 0;

  useEffect(() => {
    if (!open) {
      return;
    }
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div className="flow-rename-modal" role="presentation">
      <div
        className="flow-rename-modal__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className="flow-rename-modal__title">
          Name diagram
        </h2>
        <label className="flow-rename-modal__label" htmlFor={fieldId}>
          Diagram name
        </label>
        <input
          ref={inputRef}
          id={fieldId}
          type="text"
          className="flow-rename-modal__input"
          value={nameDraft}
          onChange={(e) => onNameDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canConfirm) {
              e.preventDefault();
              onConfirm();
            }
          }}
        />
        <div className="flow-rename-modal__actions">
          <button
            type="button"
            className="flow-rename-modal__btn flow-rename-modal__btn--primary"
            disabled={!canConfirm}
            onClick={onConfirm}
          >
            Confirm
          </button>
          <button type="button" className="flow-rename-modal__btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
