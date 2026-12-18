import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { build, output } from './build.js';
import { accountConfig, accountPolicy, offlinePolicy } from './account-config.js';
import { supportConfig, supportPolicy } from './support-config.js';
const config = accountConfig();
const support = supportConfig();

await build();
const port = Number(process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PORT must be 1024–65535.');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const policy = ['/delete-account/', '/delete-account/index.html'].includes(pathname) ? accountPolicy(config)
      : ['/support/', '/support/index.html'].includes(pathname) ? supportPolicy(support) : offlinePolicy;
    res.setHeader('Content-Security-Policy', policy + "; frame-ancestors 'none'");
    res.setHeader('X-Frame-Options', 'DENY');
    if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').some(p => p.startsWith('.'))) throw new Error('Invalid path');
    let file = path.resolve(output, `.${pathname}`);
    if (file !== output && !file.startsWith(output + path.sep)) throw new Error('Invalid path');
    try {
      if ((await stat(file)).isDirectory()) {
        if (!pathname.endsWith('/')) { res.writeHead(301, { Location: pathname + '/' }); res.end(); return; }
        file = path.join(file, 'index.html');
      }
      const content = await readFile(file);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : await readFile(path.join(output, '404.html')));
    }
  } catch { res.writeHead(400); res.end('Bad request'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Meal Planner website: http://127.0.0.1:${port}/`));
