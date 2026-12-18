/** Local-only UI rehearsal. Mock spam check and delivery; no external request or email. */
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, cp, readFile, writeFile, stat, rm } from 'node:fs/promises';
import { build, output } from '../../scripts/build.js';

await build({});
const directory = await mkdtemp(path.join(os.tmpdir(), 'mp-support-browser-'));
await cp(output, directory, { recursive: true });
const config = { enabled: true, formId: 'abcdefgh', captchaSiteKey: '6L' + 'x'.repeat(38) };
await writeFile(path.join(directory, 'assets/support/config.js'), `export default ${JSON.stringify(config)};`);
const fixture = `
let token = '', checkButton;
window.grecaptcha = {
  render(node, options) { checkButton = document.createElement('button'); checkButton.type = 'button'; checkButton.className = 'mp-text-link'; checkButton.textContent = 'Complete test spam check'; checkButton.onclick = () => { token = 'synthetic-token'; checkButton.textContent = 'Test check confirmed'; options.callback(token); }; node.append(checkButton); return 0; },
  getResponse() { return token; },
  reset() { token = ''; checkButton.textContent = 'Complete test spam check'; }
};
window.fetch = async (url) => {
  if (url !== 'https://formspree.io/f/abcdefgh') throw Error('Unexpected fixture request');
  const mode = document.querySelector('#fixture-mode').value;
  if (mode === 'network') throw Error('Fictional offline condition');
  if (mode === 'quota') return new Response(JSON.stringify({ errors: [] }), { status: 429 });
  if (mode === 'invalid') return new Response(JSON.stringify({ errors: [{field:'email'}] }), { status: 400 });
  return new Response(JSON.stringify({ok:true}), {status:200});
};
`;
await writeFile(path.join(directory, 'assets/support/fixture.js'), fixture);
const page = path.join(directory, 'support/index.html');
const controls = '<div style="padding:12px 24px;background:#f7eddf;color:#56352D">Fictional form rehearsal — no messages leave this browser. <label for="fixture-mode">Result </label><select id="fixture-mode"><option value="success">Success</option><option value="network">Offline</option><option value="quota">Rate limited</option><option value="invalid">Email rejected</option></select></div>';
await writeFile(page, (await readFile(page, 'utf8')).replace('<script type="module" src="/assets/support/app.js">', '<script src="/assets/support/fixture.js"></script><script type="module" src="/assets/support/app.js">').replace('<body>', '<body>' + controls));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };
const server = http.createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); response.end(); return; }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname.includes('\\') || pathname.split('/').some(part => part.startsWith('.'))) throw Error('path');
    let file = path.resolve(directory, '.' + pathname);
    if (!file.startsWith(directory + path.sep) && file !== directory) throw Error('path');
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    response.setHeader('Content-Type', mime[path.extname(file)] || 'text/plain');
    response.end(request.method === 'HEAD' ? undefined : await readFile(file));
  } catch { response.writeHead(404); response.end('Not found'); }
});
server.listen(4195, '127.0.0.1', () => console.log('Fictional support rehearsal: http://127.0.0.1:4195/support/'));
async function cleanup() { server.close(); await rm(directory, { recursive: true, force: true }); process.exit(0); }
process.once('SIGINT', cleanup); process.once('SIGTERM', cleanup);
