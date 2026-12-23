import { useOperationsStore } from '../stores/operations.ts';
import { useUndoStore } from '../stores/undo.ts';
import { t } from '../lib/i18n.ts';

export function UndoBar() {
  const entry = useUndoStore((s) => s.entry);
  const undo = useUndoStore((s) => s.undo);
  const dismiss = useUndoStore((s) => s.dismiss);
  const busy = useOperationsStore((s) => s.bookmarkMutationBusy);

  // The live region stays mounted so screen readers announce new content.
  return (
    <div role="status">
      {entry && (
        <div className="undo-bar">
          <span className="undo-bar-label" title={entry.label}>{entry.label}</span>
          <button type="button" className="undo-bar-action" disabled={busy} onClick={() => void undo()}>
            {t('undo_action')}
          </button>
          <button type="button" className="undo-bar-dismiss" disabled={busy} title={t('undo_dismiss')} aria-label={t('undo_dismiss')} onClick={dismiss}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
