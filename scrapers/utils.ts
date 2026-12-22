import type { HttpStatusError } from './types';

/**
 * Fetches text from a URL in Node.js with a request timeout.
 */
export async function fetchTextNode(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 10000
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`) as HttpStatusError;
      err.status = res.status;
      throw err;
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}
