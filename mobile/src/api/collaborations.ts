import { api } from '@/api/client';
import type { CollaborationDto } from '@/api/generated';

export type Collaboration = CollaborationDto;

export const COLLABORATIONS_QUERY_KEY = ['collaborations'] as const;

/** The coaches the signed-in client works with (GET /client/collaborations). */
export async function fetchCollaborations(signal?: AbortSignal): Promise<Collaboration[]> {
  const response = await api.getCollaborationsEndpoint(signal);
  return response.collaborations ?? [];
}

/** Lets one coach see (or stops them seeing) the client's data from before the link. */
export async function saveShareHistory(publicId: string, shareHistory: boolean): Promise<void> {
  await api.setCollaborationShareHistoryEndpoint(publicId, { shareHistory });
}

/** The first word of a coach's display name, for compact lists. */
export const firstName = (fullName: string | undefined): string => fullName?.trim().split(/\s+/)[0] ?? '';
