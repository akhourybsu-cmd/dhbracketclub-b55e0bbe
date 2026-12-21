// Provider endpoints are built by the caller, never supplied by a member.
export const headers = { "User-Agent": "Everlist/1.0 (https://dryhorse.app)" };

export async function bytes(response: Response, limit: number): Promise<Uint8Array> {
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw Error("Catalog response unavailable");
  }
  const reader = response.body.getReader();
  const parts = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      throw Error("Catalog response too large");
    }
    parts.push(value);
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

export async function json<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(5000) });
  return JSON.parse(new TextDecoder().decode(await bytes(response, 1_000_000)));
}
