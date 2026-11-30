import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

import { getProblemCode } from '@/api/errors';
import { ApiClient } from '@/api/generated';
import type { GetProfileResponse } from '@/api/generated';
import { PROFILE_QUERY_KEY } from '@/api/queryKeys';
import i18n from '@/i18n';
import { API_BASE_URL, API_TIMEOUT_MS } from '@/lib/config';
import { queryClient } from '@/lib/queryClient';
import { executeRefresh } from '@/lib/refresh';
import { useAuthStore } from '@/stores/auth';

const EMAIL_NOT_VERIFIED = 'EMAIL_NOT_VERIFIED';

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  // The generated client parses response bodies itself, so keep them as raw text.
  transformResponse: (data: unknown) => data,
});

http.interceptors.request.use((config) => {
  // Lets the backend localise emails (such as the verification mail) to the app language.
  config.headers['Accept-Language'] = i18n.language;
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // FastEndpoints needs a JSON body to bind on POST/PUT/PATCH; send {} so bodiless calls don't 415.
  const method = config.method?.toLowerCase();
  if ((method === 'post' || method === 'put' || method === 'patch') && config.data == null) {
    config.data = {};
  }
  return config;
});

/**
 * Marks the cached profile unverified when the gate answers EMAIL_NOT_VERIFIED, so the auth phase moves to
 * check-email. The body is raw text (see transformResponse above).
 */
function handleEmailNotVerified(raw: unknown): void {
  if (typeof raw !== 'string') return;
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return;
  }
  if (getProblemCode(body) !== EMAIL_NOT_VERIFIED) return;
  const profile = queryClient.getQueryData<GetProfileResponse>(PROFILE_QUERY_KEY);
  if (!profile) {
    void queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
  } else if (profile.emailConfirmed) {
    queryClient.setQueryData<GetProfileResponse>(PROFILE_QUERY_KEY, { ...profile, emailConfirmed: false });
  }
}

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.response?.status === 403) {
      handleEmailNotVerified(error.response.data);
      return Promise.reject(error);
    }
    const original = error.config as RetriableConfig | undefined;
    if (error.response?.status !== 401 || !original || original._retry) {
      return Promise.reject(error);
    }
    original._retry = true;

    try {
      const accessToken = await executeRefresh();
      original.headers.Authorization = `Bearer ${accessToken}`;
      return http(original);
    } catch {
      // executeRefresh already ended the session on 400/401; other failures keep it.
      return Promise.reject(error);
    }
  },
);

export const api = new ApiClient(API_BASE_URL, http);
