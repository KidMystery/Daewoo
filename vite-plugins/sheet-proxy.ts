/**
 * Dev-server proxy for Google Sheets.
 *
 * Google's CSV endpoints do not send Access-Control-Allow-Origin, so the
 * browser cannot fetch them directly. Both the Vite dev server and the
 * production host expose the same path, /api/sheet, so the client code is
 * identical in both places.
 */
import type { Plugin } from 'vite';

export function sheetProxy(): Plugin {
  return {
    name: 'dayfund-sheet-proxy',
    configureServer(server) {
      server.middlewares.use('/api/sheet', async (req, res) => {
        const url = new URL(req.url || '', 'http://localhost');
        const id = url.searchParams.get('id');
        const gid = url.searchParams.get('gid');
        const sheet = url.searchParams.get('sheet');

        if (!id || !/^[a-zA-Z0-9-_]+$/.test(id)) {
          res.statusCode = 400;
          res.end('Missing or malformed sheet id');
          return;
        }

        const target = new URL(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq`);
        target.searchParams.set('tqx', 'out:csv');
        if (gid) target.searchParams.set('gid', gid);
        else if (sheet) target.searchParams.set('sheet', sheet);

        try {
          const upstream = await fetch(target, { redirect: 'follow' });
          const body = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader('content-type', 'text/csv; charset=utf-8');
          res.setHeader('cache-control', 'no-store');
          res.end(body);
        } catch (error) {
          res.statusCode = 502;
          res.setHeader('content-type', 'text/plain');
          res.end(
            `Could not reach Google Sheets from the server: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      });
    },
  };
}
