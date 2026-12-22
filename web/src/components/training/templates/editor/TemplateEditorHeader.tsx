import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, Loader2, Lock, Redo2, Undo2 } from 'lucide-react';
import type { EditorView } from '@/components/training/templates/editor/usePlanEditorState';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  name: string;
  view: EditorView;
  onViewChange: (view: EditorView) => void;
  /** Another coach's template: no Save, no undo and no save status. */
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
  /** Replaces the breadcrumb before the name. */
  leading?: ReactNode;
  /** Extra buttons after Save. */
  actions?: ReactNode;
  secondarySave?: boolean;
  /** Set when saving is locked: Save stays pressable and calls this instead. */
  onSaveLocked?: () => void;
  /** Stands where the save status is on a read-only document. */
  readOnlyStatus?: ReactNode;
}

/** Back button, breadcrumb and name, save status, the Program | Day toggle, undo / redo and Save. */
export default function TemplateEditorHeader({
  name,
  view,
  onViewChange,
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
  leading,
  actions,
  secondarySave = false,
  onSaveLocked,
  readOnlyStatus,
}: Props) {
  const { t } = useTranslation();
  const { texts } = usePlanEditorHost();
  const views: EditorView[] = ['program', 'day'];
  return (
    <header className="@container min-h-editor-header flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-6 py-2.5">
      <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-1 basis-96 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="size-7.5 shrink-0"
            aria-label={t(texts.backLabel)}
            title={t(texts.backLabel)}
            onClick={onBack}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          {leading ?? (
            <>
              <button
                type="button"
                onClick={onBack}
                className="hidden shrink-0 text-copy text-muted-foreground outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 @min-[44rem]:inline"
              >
                {t(texts.breadcrumb)}
              </button>
              <span className="hidden text-copy text-muted-foreground @min-[44rem]:inline" aria-hidden="true">
                /
              </span>
            </>
          )}
          <h1 className="min-w-24 flex-1 truncate font-display text-auth-title font-semibold text-ink" title={name}>
            {name.trim() === '' ? t(texts.untitled) : name}
          </h1>
        </div>
        {readOnly && readOnlyStatus}
        {!readOnly && (
          <span role="status" data-testid="save-status" className="flex shrink-0 items-center gap-1.5 text-body whitespace-nowrap text-muted-foreground">
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                {t('trainingTemplates.editor.status.saving')}
              </>
            ) : dirty ? (
              t('trainingTemplates.editor.status.unsaved')
            ) : (
              <>
                <Check className="size-4" aria-hidden="true" />
                {t('trainingTemplates.editor.status.saved')}
              </>
            )}
          </span>
        )}
      </div>
      {/* The client editor has two more buttons, so there the controls wrap instead of running off a narrow column. */}
      <div className={cn('flex items-center gap-3', secondarySave ? 'max-w-full min-w-0 flex-wrap justify-end' : 'shrink-0')}>
        <div role="group" aria-label={t('trainingTemplates.editor.view.label')} className="inline-flex rounded-full bg-muted p-0.5">
          {views.map((candidate) => (
            <button
              key={candidate}
              type="button"
              aria-pressed={view === candidate}
              onClick={() => onViewChange(candidate)}
              className={cn(
                'h-7 cursor-pointer rounded-full px-3 text-copy font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                view === candidate ? 'bg-card text-ink shadow-panel' : 'text-muted-foreground hover:text-ink',
              )}
            >
              {t(`trainingTemplates.editor.view.${candidate}`)}
            </button>
          ))}
        </div>
        {!readOnly && (
          <>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                className="size-7.5"
                aria-label={t('trainingTemplates.editor.header.undo')}
                title={t('trainingTemplates.editor.header.undo')}
                disabled={!canUndo}
                onClick={onUndo}
              >
                <Undo2 className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="size-7.5"
                aria-label={t('trainingTemplates.editor.header.redo')}
                title={t('trainingTemplates.editor.header.redo')}
                disabled={!canRedo}
                onClick={onRedo}
              >
                <Redo2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <Button
              type="button"
              variant={secondarySave ? 'outline' : 'default'}
              className="h-7.5 shrink-0 px-3"
              disabled={!onSaveLocked && (!dirty || saving || saveDisabled)}
              onClick={onSaveLocked ?? onSave}
            >
              {onSaveLocked ? <Lock aria-hidden="true" /> : <Check aria-hidden="true" />}
              {t('trainingTemplates.editor.header.save')}
            </Button>
          </>
        )}
        {actions}
      </div>
    </header>
  );
}
