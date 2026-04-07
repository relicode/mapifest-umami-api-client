export const getQueryString = (params: Record<string, unknown> = {}): string =>
  Object.keys(params)
    .reduce<string[]>((arr, key) => {
      const value = params[key];
      if (value !== undefined && value !== null) {
        arr.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
      }
      return arr;
    }, [])
    .join('&');

export const buildUrl = (url: string, params: Record<string, unknown> = {}): string => {
  const qs = getQueryString(params);
  return qs ? `${url}?${qs}` : url;
};
