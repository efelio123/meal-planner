import { readFile, writeFile, mkdir, cp, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { icon } from '../src/site/icons.js';
import { accountConfig, accountPolicy, offlinePolicy } from './account-config.js';
import { supportConfig, supportPolicy } from './support-config.js';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const output = path.join(root, 'dist');
const routes = {
  'delete-account': ['/delete-account/', 'Delete account — Meal Planner', 'Securely review and delete your Meal Planner account without reinstalling the app.'],
  home: ['/', 'Meal Planner — Dinner, decided.', 'Plan your family’s meals ahead of time and build the shopping list around them. When evening comes, you already know what’s for dinner.'],
  features: ['/features/', 'Features — Meal Planner', 'Save your family’s favorite recipes, plan when to cook them, and build a shared shopping list around what you’re missing. Everything connected before the week gets busy.'],
  demo: ['/demo/', 'Try the demo — Meal Planner', 'Explore a fictional sample household. Create recipes, plan meals, and build your shopping list.'],
  story: ['/story/', 'Our story — Meal Planner', 'Meal Planner started with a familiar after-work question: what are we going to eat?'],
  faq: ['/faq/', 'Questions — Meal Planner', 'Answers about recipes, household sharing, the sample demo, and app availability.'],
  privacy: ['/privacy/', 'Privacy Policy — Meal Planner', 'How Meal Planner handles account information, shared household content, Calendar, widgets and support messages.'],
  support: ['/support/', 'Support — Meal Planner', 'Get help with sign-in, household sharing, Shopping, Calendar and widgets, or contact the creator of Meal Planner.'],
};
export async function build(env = process.env) {
  const config = accountConfig(env);
  const support = supportConfig(env);
  // Delete only this script's resolved generated dist, never a computed workspace root.
  if (path.dirname(output) !== path.resolve(root) || path.basename(output) !== 'dist') throw new Error('Unsafe output target');
  await rm(output, { recursive: true, force: true });
  await mkdir(path.join(output, 'assets'), { recursive: true });
  // Explicit allowlist: no repository-wide copy, environment files, API code, or trial data.
  await cp(path.join(root, 'public/fonts'), path.join(output, 'assets/fonts'), { recursive: true });
  await cp(path.join(root, 'public/favicon.svg'), path.join(output, 'assets/favicon.svg'));
  await cp(path.join(root, 'public/icons/LICENSE'), path.join(output, 'assets/icons-LICENSE'));
  await cp(path.join(root, 'src/demo'), path.join(output, 'assets/demo'), { recursive: true });
  await mkdir(path.join(output, 'assets/site'), { recursive: true });
  await cp(path.join(root, 'src/site/icons.js'), path.join(output, 'assets/site/icons.js'));
  await cp(path.join(root, 'src/account'), path.join(output, 'assets/account'), { recursive: true });
  await writeFile(path.join(output, 'assets/account/config.js'), `export default ${JSON.stringify(config)};\n`);
  await cp(path.join(root, 'src/support'), path.join(output, 'assets/support'), { recursive: true });
  await writeFile(path.join(output, 'assets/support/config.js'), `export default ${JSON.stringify(support)};\n`);
  const icons = [];
  for (const file of (await readdir(path.join(root, 'public/icons'))).filter(f => f.endsWith('.svg'))) {
    const source = await readFile(path.join(root, 'public/icons', file), 'utf8');
    const body = source.match(/<svg\b[^>]*>([\s\S]*?)<\/svg>/u)?.[1];
    if (!body || /<script|https?:|onload/iu.test(body)) throw new Error(`Unexpected SVG: ${file}`);
    icons.push(`<symbol id="${file.replace('.svg', '')}" viewBox="0 0 24 24">${body}</symbol>`);
  }
  await writeFile(path.join(output, 'assets/icons.svg'), `<svg xmlns="http://www.w3.org/2000/svg">${icons.join('')}</svg>`);
  const css = await readFile(path.join(root, 'src/site/styles.css'), 'utf8');
  await writeFile(path.join(output, 'assets/site.css'), css);
  const layout = await readFile(path.join(root, 'src/site/layout.html'), 'utf8');
  for (const [page, [route, title, description]] of Object.entries(routes)) {
    const content = await readFile(path.join(root, `src/site/pages/${page}.html`), 'utf8');
    let html = layout.replace('{{content}}', content).replaceAll('{{title}}', title).replaceAll('{{description}}', description)
      .replace('{{scripts}}', page === 'demo' ? '<script type="module" src="/assets/demo/app.js"></script>' : page === 'delete-account' ? '<script type="module" src="/assets/account/app.js"></script>' : page === 'support' ? '<script type="module" src="/assets/support/app.js"></script>' : '')
      .replace('{{supportDisclosure}}', support.enabled ? 'Messages are processed by Formspree and sent to Felipe’s private inbox.' : 'Messaging will be available after the private preview.')
      .replace('{{supportPrivacy}}', support.enabled ? 'The contact form uses Formspree for message handling and Google reCAPTCHA for spam prevention.' : 'The contact form is not accepting messages during this private preview. It does not load Formspree or Google reCAPTCHA. The following explains how the live form will handle messages once it is available.')
      .replace('{{featuresCurrent}}', page === 'features' ? 'aria-current="page"' : '')
      .replace('{{storyCurrent}}', page === 'story' ? 'aria-current="page"' : '')
      .replace('{{demoCurrent}}', page === 'demo' ? 'aria-current="page"' : '');
    html = html.replace(/<i data-lucide="([a-z-]+)" aria-hidden="true">\s*<\/i>/gu, (_, name) => {
      if (!icons.some(i => i.startsWith(`<symbol id="${name}"`))) throw new Error(`Missing icon ${name}`);
      return icon(name);
    });
    if (page === 'delete-account') html = html.replace(offlinePolicy, accountPolicy(config));
    if (page === 'support') html = html.replace(offlinePolicy, supportPolicy(support));
    const directory = path.join(output, route);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, 'index.html'), html);
  }
  await writeFile(path.join(output, '404.html'), layout.replace('{{content}}', '<section class="mp-page-intro mp-width"><h1>That page isn’t here.</h1><p><a class="mp-text-link" href="/">Head back to Meal Planner</a></p></section>').replaceAll('{{title}}', 'Page not found — Meal Planner').replaceAll('{{description}}', 'Page not found').replace('{{scripts}}', '').replaceAll(/\{\{\w+Current\}\}/gu, '').replace('</head>', '<meta name="robots" content="noindex"></head>').replace(/<i data-lucide="([a-z-]+)" aria-hidden="true"><\/i>/gu, (_, name) => icon(name)));
  const headers = ["/*", "  X-Content-Type-Options: nosniff", "  Referrer-Policy: no-referrer", "  X-Frame-Options: DENY", "  Cache-Control: no-store"];
  // No global CSP that would intersect with and disable account authentication.
  // Each document also carries its matching meta policy as defense in depth.
  for (const [page, [route]] of Object.entries(routes)) {
    const policy = (page === 'delete-account' ? accountPolicy(config) : page === 'support' ? supportPolicy(support) : offlinePolicy) + "; frame-ancestors 'none'";
    for (const target of route === '/' ? ['/', '/index.html'] : [route + '*']) headers.push(target, `  Content-Security-Policy: ${policy}`);
  }
  headers.push('/404.html', `  Content-Security-Policy: ${offlinePolicy}; frame-ancestors 'none'`);
  await writeFile(path.join(output, '_headers'), headers.join('\n') + '\n');
  return output;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Built static website: ${await build()}`);
}
