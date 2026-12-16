export function authParamsFromUrl(url: string): Record<string, string> {
  const params = new URLSearchParams();
  const hashIndex = url.indexOf("#");
  const queryIndex = url.indexOf("?");
  const queryEnd = hashIndex >= 0 && hashIndex > queryIndex ? hashIndex : undefined;
  const query = queryIndex >= 0 ? url.slice(queryIndex + 1, queryEnd) : "";
  const hash = hashIndex >= 0 ? url.slice(hashIndex + 1) : "";
  for (const part of [query, hash]) {
    new URLSearchParams(part).forEach((value, key) => params.set(key, value));
  }
  const result: Record<string, string> = {};
  params.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

export function isAuthCallbackUrl(url: string): boolean {
  if (!url) return false;
  if (url.includes("auth/callback")) return true;
  const params = authParamsFromUrl(url);
  return Boolean(params.access_token || params.refresh_token || params.code || params.error || params.error_description);
}
