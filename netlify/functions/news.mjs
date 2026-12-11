// GET /api/news?cat=gold  ->  recent GDELT headlines. No API key is needed.
const Q = {
  gold: '("gold price" OR "gold prices" OR bullion OR "spot gold")',
  forex: '(forex OR "currency market" OR "exchange rate")',
  crypto: '(bitcoin OR cryptocurrency OR ethereum)',
  oil: '("oil price" OR "oil prices" OR "crude oil" OR OPEC)',
  economy: '("global economy" OR inflation OR "economic growth")',
  banks: '("central bank" OR "Federal Reserve" OR "interest rate")',
  geo: '(geopolitics OR sanctions OR diplomacy OR ceasefire)',
  world: '(government OR election OR summit OR disaster)'
};

const reply = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=0, must-revalidate', 'Netlify-CDN-Cache-Control': cache, 'Netlify-Vary': 'query=cat' }
});

export default async req => {
  const cat = new URL(req.url).searchParams.get('cat') || 'world';
  if (!Object.hasOwn(Q, cat)) return reply({ error: 'Unknown category.' }, 400);
  const url = 'https://api.gdeltproject.org/api/v2/doc/doc?' + new URLSearchParams({
    query: Q[cat] + ' sourcelang:english', mode: 'ArtList', format: 'json', maxrecords: '250', sort: 'DateDesc', timespan: '24h'
  });
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(9000) });
    const text = await r.text();
    if (!r.ok || !text.trim().startsWith('{')) return reply({ error: 'The news service is busy. Try again in a minute.' }, 502);
    const seen = new Set();
    const articles = (JSON.parse(text).articles || []).filter(a => {
      const key = (a.title || '').toLowerCase();
      if (!key || !/^https?:\/\//.test(a.url) || seen.has(key)) return false;
      return seen.add(key);
    }).map(a => ({ title: a.title, url: a.url, source: a.domain, country: a.sourcecountry || '', seen: a.seendate }));
    // shared 10-minute cache keeps requests to GDELT low
    return reply({ articles, fetched: new Date().toISOString() }, 200, 'public, durable, max-age=600');
  } catch {
    return reply({ error: 'Could not reach the news service.' }, 502);
  }
};

export const config = { path: '/api/news' };
