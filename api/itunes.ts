const ITUNES_ENDPOINT = 'https://itunes.apple.com/search';

export async function GET(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const rawTerm = requestUrl.searchParams.get('term') ?? '';
  const term = rawTerm.trim().slice(0, 100);

  if (!term) {
    return new Response(
      JSON.stringify({ error: 'Missing required query parameter: term', results: [] }),
      {
        status: 400,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  const rawLimit = Number(requestUrl.searchParams.get('limit') ?? '100');
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(200, Math.round(rawLimit)))
    : 100;

  const rawCountry = (requestUrl.searchParams.get('country') ?? 'TH').trim().toUpperCase();
  const country = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : 'TH';

  const upstreamUrl = new URL(ITUNES_ENDPOINT);
  upstreamUrl.searchParams.set('term', term);
  upstreamUrl.searchParams.set('media', 'music');
  upstreamUrl.searchParams.set('entity', 'song');
  upstreamUrl.searchParams.set('limit', String(limit));
  upstreamUrl.searchParams.set('country', country);

  try {
    const upstreamResponse = await fetch(upstreamUrl.toString(), {
      headers: {
        Accept: 'application/json',
      },
    });

    if (!upstreamResponse.ok) {
      console.error('iTunes upstream error:', upstreamResponse.status);
      return new Response(
        JSON.stringify({ error: `Upstream iTunes error (${upstreamResponse.status})`, results: [] }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        },
      );
    }

    const bodyText = await upstreamResponse.text();
    return new Response(bodyText, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('iTunes proxy request failed:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to reach iTunes Search API', results: [] }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      },
    );
  }
}
