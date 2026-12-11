import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, Clock, Loader2, Redo2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  name: string;
  blockCount: number;
  /** Minutes the chip shows: the coach's override, or what the blocks add up to. */
  minutes: number;
  /** Another coach's session: no Save, no undo and no save status. */
  readOnly: boolean;
  dirty: boolean;
  saving: boolean;
  /** Save is held back, e.g. after a version conflict. */
  saveDisabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onBack: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
}

/** Back button, breadcrumb, the session's name, its blocks-and-minutes chip, save status, undo / redo and Save. */
export default function SessionEditorHeader({
  name,
  blockCount,
  minutes,
  readOnly,
  dirty,
  saving,
  saveDisabled,
  canUndo,
  canRedo,
  onBack,
  onUndo,
  onRedo,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const chip =
    blockCount === 0
      ? t('sessionsPage.content.empty')
      : `${t('sessionsPage.content.blocks', { count: blockCount })} · ${t('sessionsPage.editor.header.approx', { count: minutes })}`;
  return (
    <header className="@container min-h-editor-header flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-6 py-2.5">
      <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-1 basis-96 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="size-7.5 shrink-0"
            aria-label={t('sessionsPage.editor.back')}
            title={t('sessionsPage.editor.back')}
            onClick={onBack}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <button
            type="button"
            onClick={onBack}
            className="hidden shrink-0 text-copy text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 @min-[44rem]:inline"
          >
            {t('sessionsPage.title')}
          </button>
          <span className="hidden text-copy text-muted-foreground @min-[44rem]:inline" aria-hidden="true">
            /
          </span>
          <h1 className="min-w-24 flex-1 truncate font-display text-auth-title font-semibold text-ink" title={name}>
            {name.trim() === '' ? t('sessionsPage.editor.header.untitled') : name}
          </h1>
        </div>
        <span
          data-testid="session-chip"
          className="inline-flex h-6.5 shrink-0 items-center gap-1.5 rounded-full bg-training-soft px-2.5 text-body font-bold whitespace-nowrap text-training-ink"
        >
          <Clock className="size-3.5" aria-hidden="true" />
          {chip}
        </span>
      </div>
      {!readOnly && (
        <div className="flex shrink-0 items-center gap-3">
          <span role="status" data-testid="save-status" className="flex shrink-0 items-center gap-1.5 text-body whitespace-nowrap text-muted-foreground">
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {t('sessionsPage.editor.status.saving')}
              </>
            ) : dirty ? (
              t('sessionsPage.editor.status.unsaved')
            ) : (
              <>
                <Check className="size-4" aria-hidden="true" />
                {t('sessionsPage.editor.status.saved')}
              </>
            )}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              className="size-7.5"
              aria-label={t('sessionsPage.editor.header.undo')}
              title={t('sessionsPage.editor.header.undo')}
              disabled={!canUndo}
              onClick={onUndo}
            >
              <Undo2 className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              className="size-7.5"
              aria-label={t('sessionsPage.editor.header.redo')}
              title={t('sessionsPage.editor.header.redo')}
              disabled={!canRedo}
              onClick={onRedo}
            >
              <Redo2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <Button type="button" className="h-7.5 shrink-0 px-3" disabled={!dirty || saving || saveDisabled} onClick={onSave}>
            <Check aria-hidden="true" />
            {t('sessionsPage.editor.header.save')}
          </Button>
        </div>
      )}
    </header>
  );
}
