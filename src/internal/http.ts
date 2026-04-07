import { buildUrl } from './url.js';

export type ApiResponse<T = unknown> = {
  ok: boolean;
  status: number;
  data?: T;
  error?: unknown;
};

type Headers = Record<string, string>;

const request = async <T = unknown>(
  method: string,
  url: string,
  body: string | undefined,
  headers: Headers = {},
): Promise<ApiResponse<T>> => {
  const res = await fetch(url, {
    method,
    cache: 'no-cache',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...headers,
    },
    body,
  });

  if (res.ok) {
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  }

  const text = await res.text();
  return { ok: false, status: res.status, error: text };
};

export const httpGet = <T = unknown>(
  url: string,
  params: Record<string, unknown> = {},
  headers: Headers = {},
) => request<T>('GET', buildUrl(url, params), undefined, headers);

export const httpDelete = <T = unknown>(
  url: string,
  params: Record<string, unknown> = {},
  headers: Headers = {},
) => request<T>('DELETE', buildUrl(url, params), undefined, headers);

export const httpPost = <T = unknown>(
  url: string,
  data: unknown = {},
  headers: Headers = {},
) => request<T>('POST', url, JSON.stringify(data), headers);

export const httpPut = <T = unknown>(
  url: string,
  data: unknown = {},
  headers: Headers = {},
) => request<T>('PUT', url, JSON.stringify(data), headers);
