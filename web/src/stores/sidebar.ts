import { create } from 'zustand';

interface SidebarState {
  /** A screen asked for the icon rail; never persisted. */
  autoCollapseRequested: boolean;
  /** The user's manual choice made while the request is active; cleared on release. */
  sessionOverride: boolean | null;
  requestAutoCollapse: () => void;
  releaseAutoCollapse: () => void;
  setSessionOverride: (collapsed: boolean) => void;
}

export const useSidebarStore = create<SidebarState>((set) => ({
  autoCollapseRequested: false,
  sessionOverride: null,
  requestAutoCollapse: () => set({ autoCollapseRequested: true }),
  releaseAutoCollapse: () => set({ autoCollapseRequested: false, sessionOverride: null }),
  setSessionOverride: (collapsed) => set({ sessionOverride: collapsed }),
}));
