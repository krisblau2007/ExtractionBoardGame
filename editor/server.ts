/**
 * The data editor's server side, as a Vite plugin. It only exists while `npm run dev` runs (`apply: 'serve'`), so
 * the published game has no editor and no way to change its files. Even then it only answers this computer, and
 * only the editor page itself, so another website open in the browser cannot change the files either.
 *
 * GET  /__editor/data  every file in src/data, parsed.
 * POST /__editor/save  { files: { "cards.json": [...] }, remove: ["floor3.json"] }: checks the data with the change, then
 *                      writes the files. Only floor files can be removed.
 * /editor              the editor page (editor/index.html).
 */
import { readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { fileProblems, isDataFileName, isFloorFile, type Files } from './dataset';
import { formatJson } from './format';

const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function readAll(DATA: string): Files {
  const files: Files = {};
  for (const f of readdirSync(DATA)) if (isDataFileName(f)) files[f] = JSON.parse(readFileSync(join(DATA, f), 'utf8'));
  return files;
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

/** Only this computer, and only pages served by this dev server. A page elsewhere cannot set the header. */
function allowed(req: IncomingMessage): boolean {
  if (!LOCAL.has(req.socket.remoteAddress ?? '')) return false;
  const origin = req.headers.origin;
  if (origin && new URL(origin).host !== req.headers.host) return false;
  return req.method === 'GET' || req.headers['x-data-editor'] === '1';
}

async function body(req: IncomingMessage): Promise<unknown> {
  let text = '';
  for await (const chunk of req) text += chunk;
  return JSON.parse(text);
}

export function dataEditor(): Plugin {
  return {
    name: 'data-editor',
    apply: 'serve',
    configureServer(server) {
      const DATA = resolve(server.config.root, 'src/data');
      server.middlewares.use(async (req, res, next) => {
        const url = req.url ?? '';
        if (url === '/editor' || url === '/editor/') {
          req.url = '/editor/index.html';
          return next();
        }
        if (!url.startsWith('/__editor/')) return next();
        if (!allowed(req)) return send(res, 403, { error: 'The data editor only works from this computer.' });
        try {
          if (url === '/__editor/data' && req.method === 'GET') return send(res, 200, { files: readAll(DATA) });
          if (url === '/__editor/save' && req.method === 'POST') {
            const { files = {}, remove = [] } = (await body(req)) as { files?: Files; remove?: string[] };
            const names = Object.keys(files);
            const bad = [...names.filter((n) => !isDataFileName(n)), ...remove.filter((n) => !isFloorFile(n))];
            if (bad.length) return send(res, 400, { error: `Not names of files the editor can change: ${bad.join(', ')}` });
            if (!names.length && !remove.length) return send(res, 400, { error: 'Nothing to save.' });
            const after = { ...readAll(DATA), ...files };
            for (const name of remove) delete after[name];
            const problems = fileProblems(after);
            if (problems.length) return send(res, 422, { error: 'The data has problems, so nothing was saved.', problems });
            for (const name of names) {
              const path = join(DATA, name);
              // Keep the line endings the file already has.
              let crlf = false;
              try { crlf = readFileSync(path, 'utf8').includes('\r\n'); } catch { /* A new file. */ }
              const text = formatJson(files[name]);
              writeFileSync(path, crlf ? text.replace(/\n/g, '\r\n') : text);
            }
            for (const name of remove) unlinkSync(join(DATA, name));
            return send(res, 200, { saved: names, removed: remove });
          }
          send(res, 404, { error: 'Unknown editor request.' });
        } catch (e) {
          send(res, 500, { error: (e as Error).message });
        }
      });
    },
  };
}
