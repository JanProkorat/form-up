import { useLayoutEffect } from 'react';
import { useSidebarStore } from '@/stores/sidebar';

/** Collapses the app sidebar to its rail while the calling screen is mounted, without touching the saved choice. */
export function useAutoCollapseSidebar(): void {
  useLayoutEffect(() => {
    useSidebarStore.getState().requestAutoCollapse();
    return () => useSidebarStore.getState().releaseAutoCollapse();
  }, []);
}
