const DEV_API_BASE_URL = 'https://localhost:5001';

function resolveApiBaseUrl(): string {
  // Must be a static property access so Expo inlines it at bundle time.
  const fromEnv = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (fromEnv) {
    return fromEnv.replace(/\/+$/, '');
  }
  if (__DEV__) {
    return DEV_API_BASE_URL;
  }
  throw new Error('EXPO_PUBLIC_API_BASE_URL is not set; production builds require an explicit API base URL.');
}

export const API_BASE_URL = resolveApiBaseUrl();

function resolveWebPortalUrl(): string | undefined {
  // Must be a static property access so Expo inlines it at bundle time.
  const fromEnv = process.env.EXPO_PUBLIC_WEB_PORTAL_URL?.trim();
  return fromEnv ? fromEnv.replace(/\/+$/, '') : undefined;
}

/** Web portal address shown to coach accounts; undefined when the build does not set one. */
export const WEB_PORTAL_URL = resolveWebPortalUrl();

/** Request timeout shared by the API client and the token refresh. */
export const API_TIMEOUT_MS = 15000;
