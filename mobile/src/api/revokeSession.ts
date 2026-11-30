import axios from 'axios';

import type { LogoutRequest, RefreshTokenRequest, RefreshTokenResponse } from '@/api/generated';
import { API_BASE_URL } from '@/lib/config';

const REVOKE_TIMEOUT_MS = 5000;

const requestConfig = (accessToken?: string) => ({
  timeout: REVOKE_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  },
});

function postLogout(accessToken: string, refreshToken: string): Promise<unknown> {
  const body: LogoutRequest = { refreshToken };
  return axios.post(`${API_BASE_URL}/auth/logout`, body, requestConfig(accessToken));
}

/** Rotates the pair once, which already invalidates the old refresh token, then revokes the new one. */
async function refreshThenLogout(refreshToken: string): Promise<void> {
  const body: RefreshTokenRequest = { refreshToken };
  const { data } = await axios.post<RefreshTokenResponse>(
    `${API_BASE_URL}/auth/refresh`,
    body,
    requestConfig(),
  );
  if (!data.accessToken || !data.refreshToken) return;
  await postLogout(data.accessToken, data.refreshToken);
}

/**
 * Best-effort server-side sign-out. Uses plain axios so it never touches the auth store or the 401
 * interceptor. Never throws.
 */
export async function revokeSession(accessToken: string | null, refreshToken: string | null): Promise<void> {
  if (!refreshToken) return;
  try {
    if (!accessToken) {
      await refreshThenLogout(refreshToken);
      return;
    }
    try {
      await postLogout(accessToken, refreshToken);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        await refreshThenLogout(refreshToken);
        return;
      }
      throw error;
    }
  } catch {
    if (__DEV__) console.warn('Session revoke failed');
  }
}
