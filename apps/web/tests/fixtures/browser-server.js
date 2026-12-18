/** Local-only browser fixture. No real Clerk credentials, database or accounts. */
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, cp, readFile, writeFile, stat } from 'node:fs/promises';
import { build, output } from '../../scripts/build.js';
await build({});
const directory = await mkdtemp(path.join(os.tmpdir(), 'mp-account-browser-'));
await cp(output, directory, { recursive: true });
const origin = 'http://127.0.0.1:4182';
await writeFile(path.join(directory, 'assets/account/config.js'), `export default ${JSON.stringify({ enabled: true, apiOrigin: origin, clerkOrigin: origin, publishableKey: 'test-fixture', clerkVersion: 'test', uiVersion: 'test' })};`);
const page = path.join(directory, 'delete-account/index.html');
await writeFile(page, (await readFile(page, 'utf8')).replace("connect-src 'none'", "connect-src 'self'").replace('<main id="main"', '<p role="note">Isolated browser fixture — fictional accounts only.</p><main id="main"'));
const sdk = `
let listeners = [], verified = false;
const session = { getToken: async () => verified ? 'verified-test-token' : 'test-token', startVerification: async () => ({ supportedFirstFactors: [{ strategy: 'email_code', emailAddressId: 'test-address' }] }), prepareFirstFactorVerification: async () => ({}), attemptFirstFactorVerification: async ({code}) => { if(code !== '123456') throw Error('Invalid code'); verified = true; return { status: 'complete' }; } };
const person = { id: 'test-user' };
window.Clerk = { user: person, session, load: async () => ({}), addListener: callback => { listeners.push(callback); }, signOut: async () => { window.Clerk.user = null; window.Clerk.session = null; listeners.forEach(fn => fn({user:null})); }, mountSignIn: element => { const button = document.createElement('button'); button.textContent = 'Sign in as disposable test user'; button.onclick = () => { window.Clerk.user = person; window.Clerk.session = session; listeners.forEach(fn => fn({user:person})); }; element.append(button); } };
`;
const preview = { actor_id: 'local-test-user', request_id: 'test-request', preview_token: 'test-preview', status_receipt: 'f'.repeat(64), email: 'disposable@example.test', households: [
  { id: 'sole', name: 'Personal test household', delete_household: true },
  { id: 'shared', name: 'Shared test household', delete_household: false, requires_successor: true, successors: [{ id: 'next-owner', name: 'Test successor' }], contributions: { household_recipes: 2, catalog_items: 4, household_meal_plan_entries: 1, shopping_list_items: 3 }, affected_recipes: 1, dependent_meals: 1, dependent_shopping: 2 }
] };
let accepted = false, statusChecks = 0;
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.ttf':'font/ttf' };
http.createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  response.setHeader('Cache-Control','no-store');
  if (url.pathname.includes('/npm/')) { response.setHeader('Content-Type','text/javascript'); response.end(url.pathname.includes('clerk-js') ? sdk : 'window.__internal_ClerkUICtor = {};'); return; }
  if (url.pathname.startsWith('/v1/')) {
    let body = ''; for await (const part of request) body += part;
    response.setHeader('Content-Type','application/json');
    if (url.pathname.endsWith('/preview')) { response.end(JSON.stringify(preview)); return; }
    if (url.pathname.endsWith('/status')) {
      if (!accepted) { response.writeHead(404); response.end(JSON.stringify({detail:{code:'ACCOUNT_DELETION_RECEIPT_INVALID'}})); return; }
      response.end(JSON.stringify({ state: ++statusChecks > 1 ? 'completed' : 'pending' })); return;
    }
    if (request.headers.authorization !== 'Bearer verified-test-token') { response.writeHead(403); response.end(JSON.stringify({detail:{code:'ACCOUNT_REVERIFICATION_REQUIRED',message:'Verify identity',level:'first_factor'}})); return; }
    const values = JSON.parse(body);
    if (!values.acknowledged || !values.choices[0].delete_household_acknowledged || values.choices[1].successor_membership_id !== 'next-owner') { response.writeHead(400); response.end(JSON.stringify({detail:{message:'Incomplete choices'}})); return; }
    accepted = true; response.end(JSON.stringify({state:'pending'})); return;
  }
  try {
    let file = path.resolve(directory, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(directory + path.sep) && file !== directory) throw Error('path');
    if ((await stat(file)).isDirectory()) file = path.join(file,'index.html');
    response.setHeader('Content-Type',mime[path.extname(file)] || 'text/plain'); response.end(await readFile(file));
  } catch { response.writeHead(404); response.end('Not found'); }
}).listen(4182,'127.0.0.1',()=>console.log('Isolated fictional browser fixture: '+origin+'/delete-account/'));
