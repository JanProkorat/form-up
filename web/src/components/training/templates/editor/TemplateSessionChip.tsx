import { useTranslation } from 'react-i18next';
import { useDraggable, useDroppable } from '@dnd-kit/react';
import type { TrainingSession } from '@/api/generated';
import { CHIP_ACCEPTS, CHIP_DRAG, chipDropId } from '@/components/training/templates/editor/template-editor-drag';
import { sessionFormats, sessionMinutes } from '@/components/training/templates/editor/templateEditorModel';
import { FORMAT_ICONS, FORMAT_NAME_KEYS } from '@/components/training/workouts/workoutFormatModel';
import { FORMAT_BG_COLORS, FORMAT_COLORS } from '@/constants/training';
import { LIBRARY_SENSORS } from '@/components/training/workouts/editor/workout-editor-drag';
import { cn } from '@/lib/utils';

interface Props {
  session: TrainingSession;
  /** The chip the Session view shows. */
  selected: boolean;
  /** Another coach's template: the chip opens but does not drag or take drops. */
  readOnly: boolean;
  onOpen: (sessionId: string) => void;
}

/** One session on a day: orange top border, name, minutes and an icon per non-Standard format. Click opens it in the Session view. */
export default function TemplateSessionChip({ session, selected, readOnly, onOpen }: Props) {
  const { t } = useTranslation();
  const sessionId = session.sessionId ?? '';
  const name = session.name ?? '';
  const { ref: dragRef, isDragging } = useDraggable({
    id: `chip:${sessionId}`,
    type: CHIP_DRAG,
    data: { kind: 'chip', sessionId },
    disabled: readOnly,
    sensors: LIBRARY_SENSORS,
  });
  const { ref: dropRef, isDropTarget } = useDroppable({ id: chipDropId(sessionId), accept: CHIP_ACCEPTS, disabled: readOnly });
  const formats = sessionFormats(session);

  return (
    <div
      ref={(element) => {
        dragRef(element);
        dropRef(element);
      }}
      className={cn(
        'rounded-lg border border-line border-t-4 border-t-training bg-card shadow-panel',
        isDragging && 'opacity-50',
        (isDropTarget || selected) && 'border-ink border-t-ink ring-2 ring-ink',
      )}
    >
      <button
        type="button"
        data-testid="template-session-chip"
        title={readOnly ? undefined : t('trainingTemplates.editor.program.chipHint')}
        aria-label={t('trainingTemplates.editor.program.openSession', { name })}
        onClick={() => onOpen(sessionId)}
        className={cn(
          'flex w-full min-w-0 flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          !readOnly && 'cursor-grab active:cursor-grabbing',
        )}
      >
        <span className="truncate text-copy font-bold text-ink">{name}</span>
        <span className="flex flex-wrap items-center justify-between gap-1">
          <span className="shrink-0 text-meta whitespace-nowrap text-muted-foreground">{t('trainingTemplates.editor.program.minutes', { count: sessionMinutes(session) })}</span>
          <span className="flex items-center gap-0.5">
            {formats.map((format) => {
              const Icon = FORMAT_ICONS[format];
              return (
                <span
                  key={format}
                  role="img"
                  aria-label={t(FORMAT_NAME_KEYS[format])}
                  title={t(FORMAT_NAME_KEYS[format])}
                  className="flex size-5 shrink-0 items-center justify-center rounded-full"
                  style={{ background: FORMAT_BG_COLORS[format], color: FORMAT_COLORS[format] }}
                >
                  <Icon className="size-3" aria-hidden="true" />
                </span>
              );
            })}
          </span>
        </span>
      </button>
    </div>
  );
}
