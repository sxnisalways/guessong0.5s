import {
  ITUNES_DEFAULT_COUNTRY,
  ITUNES_DEFAULT_LIMIT,
  ITUNES_PROXY_URL,
  ITUNES_SEARCH_URL,
} from '../constants/gameConfig';
import type { RawItunesTrack, Track } from '../types/game';
import { normalizeItunesTracks, normalizeTitle } from '../utils/trackNormalizer';
import { mergeArtistTracks } from '../utils/gameEngine';

interface ItunesSearchResponse {
  resultCount?: number;
  results?: RawItunesTrack[];
}

export interface FetchArtistOptions {
  country?: string;
  limit?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const artistCache = new Map<string, Track[]>();
let jsonpCounter = 0;

export function clearItunesCache(): void {
  artistCache.clear();
}

function buildSearchParams(term: string, country: string, limit: number): URLSearchParams {
  const params = new URLSearchParams();
  params.set('term', term);
  params.set('media', 'music');
  params.set('entity', 'song');
  params.set('country', country);
  params.set('limit', String(limit));
  return params;
}

function parseItunesPayload(data: unknown): RawItunesTrack[] | null {
  if (!data || typeof data !== 'object') return null;
  const candidate = data as ItunesSearchResponse;
  if (!Array.isArray(candidate.results)) return null;
  return candidate.results;
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<RawItunesTrack[]> {
  const controller = new AbortController();
  let timedOut = false;

  const timerId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      globalThis.clearTimeout(timerId);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType && !contentType.includes('json') && !contentType.includes('javascript')) {
      throw new Error(`Unexpected content-type: ${contentType}`);
    }
    const json: unknown = await response.json();
    const results = parseItunesPayload(json);
    if (!results) {
      throw new Error('Invalid iTunes payload shape');
    }
    return results;
  } catch (err) {
    if (timedOut) {
      throw new Error('Request timed out');
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timerId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function fetchViaJsonp(
  urlWithParams: string,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<RawItunesTrack[]> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.reject(new Error('JSONP unavailable outside browser'));
  }

  return new Promise<RawItunesTrack[]>((resolve, reject) => {
    jsonpCounter += 1;
    const callbackName = `__guesssongItunesCb_${Date.now()}_${jsonpCounter}`;
    const win = window as unknown as Record<string, unknown>;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      globalThis.clearTimeout(timerId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onAbort);
      }
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
      try {
        delete win[callbackName];
      } catch {
        win[callbackName] = undefined;
      }
    };

    const fail = (reason: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(reason);
    };

    const onAbort = () => {
      fail(new DOMException('Aborted', 'AbortError'));
    };

    const timerId = globalThis.setTimeout(() => {
      fail(new Error('JSONP request timed out'));
    }, timeoutMs);

    if (externalSignal) {
      if (externalSignal.aborted) {
        fail(new DOMException('Aborted', 'AbortError'));
        return;
      }
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }

    win[callbackName] = (payload: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      const results = parseItunesPayload(payload);
      if (!results) {
        reject(new Error('Invalid JSONP payload shape'));
        return;
      }
      resolve(results);
    };

    script.src = `${urlWithParams}&callback=${encodeURIComponent(callbackName)}`;
    script.async = true;
    script.onerror = () => {
      fail(new Error('JSONP script failed to load'));
    };

    document.head.appendChild(script);
  });
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

export async function fetchArtistTracks(
  artistQuery: string,
  options: FetchArtistOptions = {},
): Promise<Track[]> {
  const trimmed = artistQuery.trim();
  if (!trimmed) {
    throw new Error('กรุณาพิมพ์ชื่อศิลปินก่อนค้นหา');
  }

  const country = options.country ?? ITUNES_DEFAULT_COUNTRY;
  const limit = options.limit ?? ITUNES_DEFAULT_LIMIT;
  const timeoutMs = options.timeoutMs ?? 8000;
  const cacheKey = `${country}:${limit}:${normalizeTitle(trimmed) || trimmed.toLowerCase()}`;

  const cached = artistCache.get(cacheKey);
  if (cached && cached.length > 0) {
    return cached;
  }

  const params = buildSearchParams(trimmed, country, limit);
  const directUrl = `${ITUNES_SEARCH_URL}?${params.toString()}`;
  const proxyUrl = `${ITUNES_PROXY_URL}?${params.toString()}`;

  let rawResults: RawItunesTrack[] | null = null;
  const errors: string[] = [];

  // 1) Direct iTunes Search API fetch
  try {
    rawResults = await fetchJsonWithTimeout(directUrl, timeoutMs, options.signal);
  } catch (err) {
    if (isAbortError(err)) throw err;
    errors.push(`direct: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2) Vercel Serverless Proxy fallback (/api/itunes)
  if (!rawResults) {
    try {
      rawResults = await fetchJsonWithTimeout(proxyUrl, timeoutMs, options.signal);
    } catch (err) {
      if (isAbortError(err)) throw err;
      errors.push(`proxy: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 3) JSONP fallback for strict CORS browsers
  if (!rawResults) {
    try {
      rawResults = await fetchViaJsonp(directUrl, timeoutMs, options.signal);
    } catch (err) {
      if (isAbortError(err)) throw err;
      errors.push(`jsonp: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (!rawResults) {
    throw new Error(
      `ไม่สามารถโหลดเพลงจาก iTunes ได้ (${errors.join(' | ')}) กรุณาลองใหม่หรือใช้ไฟล์เพลงในเครื่อง`,
    );
  }

  const normalized = normalizeItunesTracks(rawResults, trimmed);
  if (normalized.length > 0) {
    artistCache.set(cacheKey, normalized);
  }
  return normalized;
}

/**
 * Fetches tracks for 1–5 artists in parallel (reusing cache) and merges them
 * deterministically so seeded challenge links match across devices.
 */
export async function fetchMultipleArtistTracks(
  artists: readonly string[],
  options: FetchArtistOptions = {},
): Promise<{ tracks: Track[]; failedArtists: string[] }> {
  const cleaned = artists.map((a) => a.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return { tracks: [], failedArtists: [] };
  }

  const settled = await Promise.all(
    cleaned.map(async (artist) => {
      try {
        const list = await fetchArtistTracks(artist, options);
        return { artist, list, ok: true as const };
      } catch (err) {
        if (isAbortError(err)) throw err;
        return { artist, list: [] as Track[], ok: false as const };
      }
    }),
  );

  const successfulLists: Track[][] = [];
  const failedArtists: string[] = [];

  for (const item of settled) {
    if (item.ok && item.list.length > 0) {
      successfulLists.push(item.list);
    } else if (!item.ok) {
      failedArtists.push(item.artist);
    }
  }

  if (successfulLists.length === 0 && failedArtists.length > 0) {
    throw new Error(`ไม่สามารถโหลดเพลงของ ${failedArtists.join(', ')} ได้ กรุณาลองใหม่อีกครั้ง`);
  }

  return {
    tracks: mergeArtistTracks(successfulLists),
    failedArtists,
  };
}
