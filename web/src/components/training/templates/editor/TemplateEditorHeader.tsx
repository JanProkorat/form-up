import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, Loader2, Lock, Redo2, Undo2 } from 'lucide-react';
import type { EditorView } from '@/components/training/templates/editor/usePlanEditorState';
import { usePlanEditorHost } from '@/components/training/plan-editor/planEditorHost';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type SaveState = 'saved' | 'unsaved' | 'saving';

const SAVE_LABELS = [
  { state: 'unsaved', text: 'trainingTemplates.editor.header.save', icon: <span className="size-2 rounded-full bg-current" /> },
  { state: 'saving', text: 'trainingTemplates.editor.status.saving', icon: <Loader2 className="size-4 animate-spin" /> },
  { state: 'saved', text: 'trainingTemplates.editor.status.saved', icon: <Check className="size-4" /> },
] as const;

/** The Save button's content for each state, stacked in one cell so the button keeps the widest one's width. */
function SaveLabel({ state }: { state: SaveState }) {
  const { t } = useTranslation();
  return (
    <span className="grid">
      {SAVE_LABELS.map((label) => (
        <span
          key={label.state}
          aria-hidden={label.state !== state || undefined}
          className={cn('col-start-1 row-start-1 flex items-center justify-center gap-1.5', label.state !== state && 'invisible')}
        >
          <span aria-hidden="true" className="flex size-4 items-center justify-center">
            {label.icon}
          </span>
          {t(label.text)}
        </span>
      ))}
    </span>
  );
}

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
  const saveState: SaveState = saving ? 'saving' : dirty ? 'unsaved' : 'saved';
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
          // Sighted users read the state off the Save button; this announces each change.
          <span role="status" data-testid="save-status" className="sr-only">
            {t(`trainingTemplates.editor.status.${saveState}`)}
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
                data-editor-history=""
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
                data-editor-history=""
              >
                <Redo2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <Button
              type="button"
              variant={secondarySave ? 'outline' : 'default'}
              className="h-7.5 shrink-0 px-3"
              disabled={!onSaveLocked && (!dirty || saving || saveDisabled)}
              title={!onSaveLocked && saveState === 'unsaved' ? t('trainingTemplates.editor.status.unsaved') : undefined}
              onClick={onSaveLocked ?? onSave}
            >
              {onSaveLocked ? (
                <>
                  <Lock aria-hidden="true" />
                  {t('trainingTemplates.editor.header.save')}
                </>
              ) : (
                <SaveLabel state={saveState} />
              )}
            </Button>
          </>
        )}
        {actions}
      </div>
    </header>
  );
}
