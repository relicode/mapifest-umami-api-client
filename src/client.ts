import { httpDelete, httpGet, httpPost, httpPut, type ApiResponse } from './internal/http.js';
import { buildUrl } from './internal/url.js';
import type {
  DateRange,
  Empty,
  Report,
  SearchParams,
  SearchResult,
  SendEvent,
  SessionActivity,
  SessionData,
  Share,
  Team,
  TeamSearchParams,
  TeamUser,
  User,
  UserSearchParams,
  Website,
  WebsiteActive,
  WebsiteDataField,
  WebsiteDataValue,
  WebsiteEvent,
  WebsiteEventData,
  WebsiteEventDataStats,
  WebsiteEventMetric,
  WebsiteMetric,
  WebsitePageviews,
  WebsiteSearchParams,
  WebsiteSession,
  WebsiteSessionData,
  WebsiteSessionStats,
  WebsiteSessionWeekly,
  WebsiteStats,
} from './types.js';

export const API_KEY_HEADER = 'x-umami-api-key';

export type UmamiApiClientOptions = {
  userId?: string;
  secret?: string;
  apiEndpoint?: string;
  apiKey?: string;
};

type Headers = Record<string, string>;

type FilterParams = {
  url?: string;
  referrer?: string;
  title?: string;
  query?: string;
  event?: string;
  host?: string;
  os?: string;
  browser?: string;
  device?: string;
  country?: string;
  region?: string;
  city?: string;
  tag?: string;
};

// Lazy-loaded crypto module: only loaded when an auth token actually needs to
// be computed. API-key-only consumers (the common case) never trigger this,
// which keeps `node:crypto` and `Buffer` out of browser bundles entirely.
type CryptoModule = typeof import('./internal/crypto.js');
let cryptoModulePromise: Promise<CryptoModule> | undefined;
const loadCrypto = (): Promise<CryptoModule> =>
  (cryptoModulePromise ??= import('./internal/crypto.js'));

export const createUmamiApiClient = (options: UmamiApiClientOptions = {}) => {
  let apiEndpoint = options.apiEndpoint ?? '';
  let apiKey = options.apiKey;

  // Auth state is stored raw and tokenized lazily on first request that needs
  // it. `bearerPromise` caches the in-flight (or resolved) `Bearer <token>`
  // promise so concurrent requests share one computation and never observe a
  // half-populated cache. Any state mutation (`setSecret`/`setAuthToken`)
  // clears it so the next request recomputes.
  let rawSecret: string | undefined = options.secret;
  let pendingAuthData: Record<string, unknown> | undefined = options.userId
    ? { userId: options.userId }
    : undefined;
  let bearerPromise: Promise<string> | undefined;

  const invalidateBearer = () => {
    bearerPromise = undefined;
  };

  const setAuthToken = (data: Record<string, unknown>) => {
    pendingAuthData = data;
    invalidateBearer();
  };

  const setSecret = (secret: string) => {
    rawSecret = secret;
    invalidateBearer();
  };

  const setApiEndpoint = (url: string) => {
    apiEndpoint = url;
  };

  // Upstream `next-basics` exposed this method as `setApiEndPoint` (note the
  // capital "P"). Kept as an alias for drop-in compatibility.
  const setApiEndPoint = setApiEndpoint;

  const setApiKey = (key: string) => {
    apiKey = key;
  };

  const computeBearer = async (
    secret: string,
    data: Record<string, unknown>,
  ): Promise<string> => {
    const { hash, createSecureToken } = await loadCrypto();
    return `Bearer ${createSecureToken(data, hash(secret))}`;
  };

  const resolveBearer = (): Promise<string> => {
    if (bearerPromise) return bearerPromise;
    if (!rawSecret || !pendingAuthData) {
      throw new Error(
        'mapifest-umami-api-client: cannot build Bearer token — both `secret` and ' +
          '`userId`/`setAuthToken(...)` are required. Use `apiKey` if you do not have a secret.',
      );
    }
    const promise = computeBearer(rawSecret, pendingAuthData);
    // Cache the in-flight promise so concurrent callers share it, but evict it
    // on failure so a follow-up call can retry with a fresh attempt instead of
    // permanently re-throwing the cached rejection.
    bearerPromise = promise;
    promise.catch(() => {
      if (bearerPromise === promise) bearerPromise = undefined;
    });
    return promise;
  };

  const getHeaders = async (extra: Headers = {}): Promise<Headers> => {
    const headers: Headers = {};
    // Skip the (potentially crypto-loading) auth path entirely if no secret
    // was ever supplied. This is what keeps API-key-only consumers crypto-free.
    if (rawSecret || pendingAuthData) {
      headers.authorization = await resolveBearer();
    }
    if (apiKey) headers[API_KEY_HEADER] = apiKey;
    // Caller-supplied headers win. If a caller explicitly passes an
    // `authorization` (or `x-umami-api-key`) they get to override the
    // closure-level auth for that one call.
    return { ...headers, ...extra };
  };

  const get = async <T = unknown>(
    path: string,
    params?: Record<string, unknown>,
    headers?: Headers,
  ): Promise<ApiResponse<T>> =>
    httpGet<T>(buildUrl(`${apiEndpoint}/${path}`, params), undefined, await getHeaders(headers));

  const post = async <T = unknown>(
    path: string,
    data?: unknown,
    headers?: Headers,
  ): Promise<ApiResponse<T>> =>
    httpPost<T>(`${apiEndpoint}/${path}`, data, await getHeaders(headers));

  const put = async <T = unknown>(
    path: string,
    data?: unknown,
    headers?: Headers,
  ): Promise<ApiResponse<T>> =>
    httpPut<T>(`${apiEndpoint}/${path}`, data, await getHeaders(headers));

  const del = async <T = unknown>(
    path: string,
    params?: Record<string, unknown>,
    headers?: Headers,
  ): Promise<ApiResponse<T>> =>
    httpDelete<T>(buildUrl(`${apiEndpoint}/${path}`, params), undefined, await getHeaders(headers));

  // ── users ────────────────────────────────────────────────────────────────
  const createUser = (data: { id?: string; username: string; password: string; role?: string }) =>
    post<User>('users', data);

  const getUser = (userId: string) => get<User>(`users/${userId}`);

  const getUsers = (params?: UserSearchParams) =>
    get<SearchResult<User[]>>('users', params as Record<string, unknown>);

  const getUserUsage = (userId: string, params: { startAt: number; endAt: number }) =>
    get(`users/${userId}/usage`, params);

  const getUserTeams = (userId: string, params?: TeamSearchParams) =>
    get<SearchResult<Team[]>>(`users/${userId}/teams`, params as Record<string, unknown>);

  const getUserWebsites = (userId: string, params?: WebsiteSearchParams) =>
    get<SearchResult<Website[]>>(`users/${userId}/websites`, params as Record<string, unknown>);

  const deleteUser = (userId: string) => del<Empty>(`users/${userId}`);

  const updateUser = (userId: string, data: { username: string; password: string }) =>
    post<User>(`users/${userId}`, data);

  // ── shares & reports ─────────────────────────────────────────────────────
  const getShare = (shareId: string) => get<Share>(`share/${shareId}`);

  const getReport = (reportId: string) => get<Report>(`reports/${reportId}`);

  const updateReport = (
    reportId: string,
    data: {
      websiteId: string;
      type: string;
      name: string;
      description: string;
      parameters: string;
    },
  ) => post<Report>(`reports/${reportId}`, data);

  const deleteReport = (reportId: string) => del<Report>(`reports/${reportId}`);

  const getReports = (params?: SearchParams) =>
    get<SearchResult<Report[]>>('reports', params as Record<string, unknown>);

  const createReport = (data: {
    websiteId: string;
    name: string;
    type: string;
    description: string;
    parameters: Record<string, unknown>;
  }) => post<Report>('reports', data);

  // ── websites ─────────────────────────────────────────────────────────────
  const createWebsite = (data: { name: string; domain: string; shareId?: string; teamId?: string }) =>
    post<Website>('websites', data);

  const getWebsite = (websiteId: string) => get<Website>(`websites/${websiteId}`);

  const updateWebsite = (
    websiteId: string,
    params: { name: string; domain: string; shareId: string },
  ) => post<Empty>(`websites/${websiteId}`, params);

  const deleteWebsite = (websiteId: string) => del<Empty>(`websites/${websiteId}`);

  const resetWebsite = (websiteId: string) => post<Empty>(`websites/${websiteId}/reset`);

  const getWebsites = (params?: WebsiteSearchParams) =>
    get<SearchResult<Website[]>>('websites', params as Record<string, unknown>);

  const getWebsiteActive = (websiteId: string) =>
    get<WebsiteActive>(`websites/${websiteId}/active`);

  const getWebsiteReports = (websiteId: string) => get<Report[]>(`websites/${websiteId}/reports`);

  const getWebsiteValues = (websiteId: string, params: { startAt: number; endAt: number }) =>
    get(`websites/${websiteId}/values`, params);

  const getWebsiteEvents = (
    websiteId: string,
    params: { startAt: string; endAt: string; query?: string },
  ) => get<SearchResult<WebsiteEvent[]>>(`websites/${websiteId}/events`, params);

  const getWebsiteSessions = (websiteId: string, params: { startAt: string; endAt: string }) =>
    get<SearchResult<WebsiteSession[]>>(`websites/${websiteId}/sessions`, params);

  const getWebsiteSessionsWeekly = (
    websiteId: string,
    params: { startAt: string; endAt: string },
  ) => get<WebsiteSessionWeekly>(`websites/${websiteId}/sessions/weekly`, params);

  const getWebsiteSessionStats = (
    websiteId: string,
    params: { startAt: string; endAt: string } & FilterParams,
  ) => get<WebsiteSessionStats>(`websites/${websiteId}/sessions/stats`, params);

  const getWebsiteSession = (websiteId: string, sessionId: string) =>
    get<SearchResult<WebsiteSession>>(`websites/${websiteId}/sessions/${sessionId}`);

  const getSessionActivity = (
    websiteId: string,
    sessionId: string,
    params: { startAt: string; endAt: string },
  ) =>
    get<SearchResult<SessionActivity[]>>(
      `websites/${websiteId}/sessions/${sessionId}/activity`,
      params,
    );

  const getSessionData = (websiteId: string, sessionId: string) =>
    get<SearchResult<SessionData[]>>(`websites/${websiteId}/sessions/${sessionId}/properties`);

  const getEventMetrics = (
    websiteId: string,
    params: { startAt: string; endAt: string; unit: string; timezone: string } & FilterParams,
  ) => get<WebsiteEventMetric[]>(`websites/${websiteId}/events/series`, params);

  const getWebsiteMetrics = (
    websiteId: string,
    params: { type: string; startAt: number; endAt: number; limit?: number } & FilterParams,
  ) => get<SearchResult<WebsiteMetric[]>>(`websites/${websiteId}/metrics`, params);

  const getWebsitePageviews = (
    websiteId: string,
    params: { startAt: number; endAt: number; unit: string; timezone: string } & FilterParams,
  ) => get<WebsitePageviews>(`websites/${websiteId}/pageviews`, params);

  const getWebsiteStats = (
    websiteId: string,
    params: { startAt: number; endAt: number } & FilterParams,
  ) => get<WebsiteStats>(`websites/${websiteId}/stats`, params);

  // ── teams ────────────────────────────────────────────────────────────────
  const createTeam = (data: { name: string }) => post<Team>('teams', data);

  const getTeam = (teamId: string) => get<Team>(`teams/${teamId}`);

  const getTeams = (params?: TeamSearchParams) =>
    get<SearchResult<Team[]>>('teams', params as Record<string, unknown>);

  const joinTeam = (data: { accessCode: string }) => post<Team>('teams/join', data);

  const getTeamUsers = (teamId: string, params?: UserSearchParams) =>
    get<SearchResult<User[]>>(`teams/${teamId}/users`, params as Record<string, unknown>);

  const getTeamUser = (teamId: string, userId: string) =>
    get<User>(`teams/${teamId}/users/${userId}`);

  const createTeamUser = (teamId: string, data: { userId: string; role: string }) =>
    post<TeamUser>(`teams/${teamId}/users`, data);

  const updateTeamMember = (teamId: string, userId: string, data: { role: string }) =>
    post<TeamUser>(`teams/${teamId}/users/${userId}`, data);

  const deleteTeamUser = (teamId: string, userId: string) =>
    del<Empty>(`teams/${teamId}/users/${userId}`);

  const getTeamWebsites = (teamId: string, params?: WebsiteSearchParams) =>
    get<SearchResult<Website[]>>(`teams/${teamId}/websites`, params as Record<string, unknown>);

  const createTeamWebsite = (
    teamId: string,
    data: { name: string; domain: string; shareId?: string },
  ) => post<Website>(`teams/${teamId}/websites`, data);

  const deleteTeamWebsite = (teamId: string, websiteId: string) =>
    del<Empty>(`teams/${teamId}/websites/${websiteId}`);

  const updateTeam = (teamId: string, data: { name: string; accessCode: string }) =>
    post<Empty>(`teams/${teamId}`, data);

  const deleteTeam = (teamId: string) => del<Empty>(`teams/${teamId}`);

  // ── auth & me ────────────────────────────────────────────────────────────
  const login = (username: string, password: string) =>
    post<{ token: string; user: User }>('auth/login', { username, password });

  const verify = () => get<User>('auth/verify');

  const getMe = () => get<User>('me');

  const getMyWebsites = (params?: WebsiteSearchParams) =>
    get<SearchResult<Website[]>>('me/websites', params as Record<string, unknown>);

  const getMyTeams = (params?: TeamSearchParams) =>
    get<SearchResult<Team[]>>('me/teams', params as Record<string, unknown>);

  const updateMyPassword = (data: { currentPassword: string; newPassword: string }) =>
    post('me/password', data);

  // ── realtime & event data ────────────────────────────────────────────────
  const getRealtime = (websiteId: string, data: { startAt: number }) =>
    get(`realtime/${websiteId}`, data);

  const getEventDataEvents = (
    websiteId: string,
    params: { startAt: number; endAt: number; event?: string },
  ) => get<WebsiteEventData[]>(`websites/${websiteId}/event-data/events`, { websiteId, ...params });

  const getEventDataStats = (websiteId: string, params: { startAt: number; endAt: number }) =>
    get<WebsiteEventDataStats>(`websites/${websiteId}/event-data/stats`, { websiteId, ...params });

  const getEventDataValues = (
    websiteId: string,
    params: { startAt: number; endAt: number; eventName: string; propertyName: string },
  ) => get<WebsiteDataValue[]>(`websites/${websiteId}/event-data/values`, { websiteId, ...params });

  const getEventDataFields = (websiteId: string, params: { startAt: number; endAt: number }) =>
    get<WebsiteDataField[]>(`websites/${websiteId}/event-data/fields`, { websiteId, ...params });

  const getSessionDataProperties = (
    websiteId: string,
    params: { startAt: number; endAt: number },
  ) =>
    get<WebsiteSessionData[]>(`websites/${websiteId}/session-data/properties`, {
      websiteId,
      ...params,
    });

  const getSessionDataValues = (
    websiteId: string,
    params: { startAt: number; endAt: number; eventName: string; propertyName: string },
  ) =>
    get<WebsiteDataValue[]>(`websites/${websiteId}/session-data/values`, { websiteId, ...params });

  const transferWebsite = (websiteId: string, params: { userId?: string; teamId?: string }) =>
    post(`websites/${websiteId}/transfer`, { websiteId, ...params });

  // ── reports ──────────────────────────────────────────────────────────────
  const runFunnelReport = (data: {
    websiteId: string;
    urls: string[];
    window: number;
    dateRange: DateRange;
  }) => post('reports/funnel', data);

  const runInsightsReport = (data: {
    websiteId: string;
    dateRange: DateRange;
    fields: { name: string; type: string; label: string }[];
    filters: { name: string; type: string; filter: string; value: string }[];
    groups: { name: string; type: string }[];
  }) => post('reports/insights', data);

  const runRetentionReport = (data: {
    websiteId: string;
    dateRange: DateRange & { timezone: string };
  }) => post('reports/retention', data);

  const runUTMReport = (data: { websiteId: string; dateRange: DateRange }) =>
    post('reports/utm', data);

  const runGoalsReport = (data: { websiteId: string; dateRange: DateRange }) =>
    post('reports/goals', data);

  const runJourneyReport = (data: { websiteId: string; dateRange: DateRange }) =>
    post('reports/journey', data);

  const runRevenueReport = (data: { websiteId: string; dateRange: DateRange }) =>
    post('reports/revenue', data);

  const runAttributionReport = (data: { websiteId: string; dateRange: DateRange }) =>
    post('reports/attribution', data);

  // ── ingest ───────────────────────────────────────────────────────────────
  const send = (data: SendEvent) => post('send', data);

  const batch = (data: SendEvent[]) => post('batch', data);

  const heartbeat = () => get('heartbeat');

  return {
    // config
    setAuthToken,
    setSecret,
    setApiEndpoint,
    setApiEndPoint,
    setApiKey,
    // raw verbs
    get,
    post,
    put,
    del,
    // users
    createUser,
    getUser,
    getUsers,
    getUserUsage,
    getUserTeams,
    getUserWebsites,
    deleteUser,
    updateUser,
    // shares & reports
    getShare,
    getReport,
    updateReport,
    deleteReport,
    getReports,
    createReport,
    // websites
    createWebsite,
    getWebsite,
    updateWebsite,
    deleteWebsite,
    resetWebsite,
    getWebsites,
    getWebsiteActive,
    getWebsiteReports,
    getWebsiteValues,
    getWebsiteEvents,
    getWebsiteSessions,
    getWebsiteSessionsWeekly,
    getWebsiteSessionStats,
    getWebsiteSession,
    getSessionActivity,
    getSessionData,
    getEventMetrics,
    getWebsiteMetrics,
    getWebsitePageviews,
    getWebsiteStats,
    // teams
    createTeam,
    getTeam,
    getTeams,
    joinTeam,
    getTeamUsers,
    getTeamUser,
    createTeamUser,
    updateTeamMember,
    deleteTeamUser,
    getTeamWebsites,
    createTeamWebsite,
    deleteTeamWebsite,
    updateTeam,
    deleteTeam,
    // auth & me
    login,
    verify,
    getMe,
    getMyWebsites,
    getMyTeams,
    updateMyPassword,
    // realtime & event data
    getRealtime,
    getEventDataEvents,
    getEventDataStats,
    getEventDataValues,
    getEventDataFields,
    getSessionDataProperties,
    getSessionDataValues,
    transferWebsite,
    // reports
    runFunnelReport,
    runInsightsReport,
    runRetentionReport,
    runUTMReport,
    runGoalsReport,
    runJourneyReport,
    runRevenueReport,
    runAttributionReport,
    // ingest
    send,
    batch,
    heartbeat,
  };
};

export type UmamiApiClient = ReturnType<typeof createUmamiApiClient>;

// `process.env` is not guaranteed to exist in every runtime (most notably
// non-bundler browsers and some edge runtimes). Read it through a guarded
// helper so `getClient()` never throws a `ReferenceError` just because an env
// lookup was attempted on a runtime where `process` is undefined.
const readEnv = (name: string): string | undefined => {
  try {
    return typeof process !== 'undefined' ? process.env?.[name] : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Convenience factory that defaults options from environment variables:
 * `UMAMI_API_CLIENT_USER_ID`, `UMAMI_API_CLIENT_SECRET`,
 * `UMAMI_API_CLIENT_ENDPOINT`, `UMAMI_API_KEY`.
 */
export const getClient = (params: UmamiApiClientOptions = {}): UmamiApiClient =>
  createUmamiApiClient({
    userId: params.userId ?? readEnv('UMAMI_API_CLIENT_USER_ID'),
    secret: params.secret ?? readEnv('UMAMI_API_CLIENT_SECRET'),
    apiEndpoint: params.apiEndpoint ?? readEnv('UMAMI_API_CLIENT_ENDPOINT'),
    apiKey: params.apiKey ?? readEnv('UMAMI_API_KEY'),
  });
