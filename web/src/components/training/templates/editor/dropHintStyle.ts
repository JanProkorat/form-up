/**
 * Every drop target of the template editor carries a transparent dashed outline, so the drop hint fades in and out
 * instead of popping. Pair it with {@link DROP_HINT_ON} and mark the hinted state with `data-drop-hint`.
 */
export const DROP_HINT_BASE =
  'outline-2 -outline-offset-2 outline-dashed outline-transparent transition-[outline-color,background-color] duration-150 ease-out motion-reduce:transition-none';

/** The shown drop hint: the training tint and a dashed training outline. */
export const DROP_HINT_ON = 'bg-training-soft outline-dashed outline-training';
