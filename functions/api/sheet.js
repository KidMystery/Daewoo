/**
 * Cloudflare Pages Function: GET /api/sheet?id=<sheetId>&gid=<tabId>
 *
 * Mirrors vite-plugins/sheet-proxy.ts so the deployed app uses the exact same
 * client code path. Deploy with:  npx wrangler pages deploy dist
 */
export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const id = url.searchParams.get('id');
  const gid = url.searchParams.get('gid');
  const sheet = url.searchParams.get('sheet');

  if (!id || !/^[a-zA-Z0-9-_]+$/.test(id)) {
    return new Response('Missing or malformed sheet id', { status: 400 });
  }

  const target = new URL(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq`);
  target.searchParams.set('tqx', 'out:csv');
  if (gid) target.searchParams.set('gid', gid);
  else if (sheet) target.searchParams.set('sheet', sheet);

  const upstream = await fetch(target.toString(), { redirect: 'follow' });
  const body = await upstream.text();

  return new Response(body, {
    status: upstream.status,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  });
}
