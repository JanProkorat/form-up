/** Tailwind `md` breakpoint: below it an editor's side panel overlays the content, so it starts closed. */
const MD_QUERY = '(min-width: 768px)';

/** Initial open state for an `EditorSidePanel`: open from the `md` breakpoint up, closed on a phone. */
export function sidePanelStartsOpen(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia(MD_QUERY).matches;
}
