import type { TFunction } from 'i18next';
import { readChipDrag, readDayColumnDrag, readDropTarget, readWeekDrag } from '@/components/training/templates/editor/template-editor-drag';
import { locateSession, type WeeksDoc } from '@/components/training/templates/editor/templateEditorModel';

const KEY = 'trainingTemplates.editor';


interface Entity {
  id: string | number;
  data?: unknown;
}

// The library does not export the type of its `announcements` option, so only what is read here is declared.
type Announce = (event: { operation: { source: Entity | null; target?: Entity | null }; canceled?: boolean }) => string | undefined;

/** The words for a dragged or targeted item, or undefined when it has none; ids are never read out. */
function describe({ id, data }: Entity, doc: WeeksDoc, t: TFunction): string | undefined {
  const session = (sessionId: string) => {
    const name = locateSession(doc, sessionId)?.session.name?.trim();
    return name || t(`${KEY}.sessionView.newSession`);
  };
  const dayName = (day: number) => t(`${KEY}.sessionView.dayLong.${day}`);
  const week = readWeekDrag(data);
  if (week) {
    return t(`${KEY}.program.week`, { number: week.weekNumber });
  }
  const column = readDayColumnDrag(data);
  if (column) {
    return dayName(column.dayOfWeek);
  }
  const chip = readChipDrag(data);
  if (chip) {
    return session(chip.sessionId);
  }
  const name = typeof data === 'object' && data !== null ? (data as { name?: unknown }).name : undefined;
  if (typeof name === 'string' && name) {
    return name;
  }
  const target = readDropTarget(id);
  if (target?.kind === 'day') {
    return `${t(`${KEY}.program.week`, { number: target.weekNumber })}, ${dayName(target.dayOfWeek)}`;
  }
  return target ? session(target.sessionId) : undefined;
}

/** The drag library's screen reader announcements; `current` is read at the time of each event. */
export function dragAnnouncements(current: () => { doc: WeeksDoc; t: TFunction }): Record<'dragstart' | 'dragover' | 'dragend', Announce> {
  const say = (key: string, source: Entity, target?: Entity) => {
    const { doc, t } = current();
    return t(`${KEY}.dragAnnounce.${key}`, {
      item: describe(source, doc, t) ?? t(`${KEY}.dragAnnounce.item`),
      target: target && describe(target, doc, t),
    });
  };
  /** A target worth naming: another item than the dragged one, with words for it. */
  const named = (source: Entity, target: Entity | null | undefined): Entity | undefined => {
    const { doc, t } = current();
    return target && target.id !== source.id && describe(target, doc, t) ? target : undefined;
  };
  return {
    dragstart: ({ operation: { source } }) => (source ? say('start', source) : undefined),
    dragover: ({ operation: { source, target } }) => {
      const over = source ? named(source, target) : undefined;
      return source && over ? say('over', source, over) : undefined;
    },
    dragend: ({ operation: { source, target }, canceled }) => {
      if (!source) {
        return undefined;
      }
      if (canceled) {
        return say('cancel', source);
      }
      const onto = named(source, target);
      return onto ? say('endOn', source, onto) : say('end', source);
    },
  };
}
