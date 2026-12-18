import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { build, root, output } from '../scripts/build.js';

test('build generates all real routes, self-hosted assets and isolation policy', async () => {
  await build();
  const externalLinks = new Set(['https://clerk.com/legal/privacy', 'https://formspree.io/legal/privacy-policy/', 'https://policies.google.com/privacy', 'https://policies.google.com/terms']);
  for (const page of ['', 'features', 'demo', 'story', 'faq', 'privacy', 'support']) {
    const html = await readFile(path.join(output, page, 'index.html'), 'utf8');
    assert.match(html, /<!doctype html>/u);
    assert.equal((html.match(/<h1\b/gu) || []).length, 1, page);
    assert.match(html, /connect-src 'none'/u);
    const runtimeHtml = [...externalLinks].reduce((text, link) => text.replaceAll(link, ''), html);
    assert.ok(!/window\.openai|data-lucide|\{\{|EXPO_PUBLIC|clerk\.|workers\.dev|tailscale|fetch\(/iu.test(runtimeHtml), page);
    for (const [, attribute, url] of html.matchAll(/(href|src)="(https?:\/\/[^"]+)"/gu)) {
      assert.ok(['privacy', 'support'].includes(page) && attribute === 'href' && externalLinks.has(url), `Unreviewed external asset/link: ${url}`);
    }
    assert.ok(!/<script[^>]+src="https?:/u.test(html), 'No external runtime script in the unconfigured build');
    assert.ok(!/mailto:/iu.test(html), 'The receiving email is never published');
    for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"#]*)(?:#[^"]*)?"/gu)) {
      const target = path.join(output, href);
      assert.ok(await stat(target), `${page}: ${href}`);
    }
    assert.match(html, /href="\/" aria-label="Meal Planner home"/u);
    assert.ok(html.includes('Less time sorting out dinner.<br>More time together.'), 'Shared footer uses the approved family-time line');
  }
  const demo = await readFile(path.join(output, 'demo/index.html'), 'utf8');
  assert.match(demo, /type="module" src="\/assets\/demo\/app.js"/u);
  assert.match(demo, /<dialog/u);
  const home = await readFile(path.join(output, 'index.html'), 'utf8');
  assert.ok(!home.includes('type="module"'), 'Marketing remains readable without JavaScript');
  assert.ok(!home.includes('Build notes'));
  assert.ok(home.includes('<h1 data-home-headline>Dinner,<br>decided.</h1>'), 'Hero uses the approved headline');
  const heroDescription = 'Plan your family’s meals ahead of time and build the shopping list around them. When evening comes, you already know what’s for dinner.';
  assert.ok(home.includes(`<p>${heroDescription}</p>`), 'Hero uses the approved family-focused supporting copy');
  assert.ok(home.includes('<title>Meal Planner — Dinner, decided.</title>'), 'Home title matches the headline');
  assert.ok(home.includes(`<meta name="description" content="${heroDescription}">`), 'Home description matches the supporting copy');
  assert.ok(home.includes(`<meta property="og:description" content="${heroDescription}">`), 'Social description matches the supporting copy');
  assert.ok(!home.includes('No download. No account. Just a sample week to try.'), 'Remove the hero CTA caption');
  assert.ok(!home.includes('A week, a few favorites.'), 'Remove the unclear screenshot caption');
  assert.ok(!home.includes('Sample household'), 'Remove the screenshot household label');
  const features = await readFile(path.join(output, 'features/index.html'), 'utf8');
  assert.ok(features.includes('<h1>A plan for the week.<br>One less daily decision.</h1>'), 'Features uses the approved title');
  const featuresDescription = 'Save your family’s favorite recipes, plan when to cook them, and build a shared shopping list around what you’re missing. Everything connected before the week gets busy.';
  assert.ok(features.includes(`<p>${featuresDescription}</p>`), 'Features uses the approved subtitle');
  assert.ok(features.includes(`<meta name="description" content="${featuresDescription}">`), 'Features metadata matches the approved introduction');
  assert.match(features, /class="mp-app-meal-label">Breakfast<\/div>[\s\S]*class="mp-app-meal-label">Lunch<\/div>[\s\S]*class="mp-app-meal-label">Dinner<\/div>/u, 'Plan illustration includes all three meal slots in order');
  assert.ok(features.includes('Add lunch'), 'Plan illustration includes the lunch entry action');
  assert.ok(features.includes('Only buy what<br>you’re missing.'), 'Shopping heading describes buying missing ingredients');
  assert.ok(features.includes('Check what you already have at home'), 'Supporting copy makes the household’s ingredient check explicit');
  assert.ok(features.includes('<span class="mp-app-primary">Done</span>'), 'Amount illustration matches the app action without an interactive demo link');
  assert.ok(!features.includes('Try adjusting an amount'), 'Remove the old demo-link wording');
  assert.ok(features.includes('From dinner ingredients to dish soap, keep everything your household needs on one shared shopping list. Add groceries, toiletries, and cleaning supplies, organize by store, and check things off as you shop.'), 'Household section explains non-food shopping');
  assert.ok(features.includes('<strong>Dish soap</strong>\n<small>1 bottle · Market</small>'), 'Shopping illustration includes a household essential');
  assert.ok(features.includes('To buy <small>3</small>'), 'Illustration count includes all three items');
  assert.equal((features.match(/aria-label="Illustrative [^"]+ item"/gu) || []).length, 3, 'Shopping illustration has three item checkboxes');
  const story = await readFile(path.join(output, 'story/index.html'), 'utf8');
  assert.ok(story.includes('<h1>We wanted our<br>evenings back.</h1>'), 'Story leads with the approved origin headline');
  assert.ok(story.includes('Meal Planner started with a familiar after-work question: what are we going to eat?'), 'Story explains the everyday problem');
  assert.ok(story.includes('Some evenings, my wife and I could spend an hour trying to answer it.'), 'Story uses the approved personal experience');
  assert.ok(story.includes('<h2>The difference was having a plan.</h2>'), 'Story connects planning with calmer evenings');
  assert.ok(story.includes('<h2>Built at home. Used at home.</h2>'), 'Story retains the household-testing perspective');
  assert.ok(story.includes('Because remembering dish soap matters, too.'), 'Story includes whole-household shopping');
  assert.ok(!story.includes('<aside') && !story.includes('<blockquote'), 'Story has no right-hand quote card');
  assert.ok(story.includes('Dinner wasn’t another decision waiting for us after work.</p>'), 'Quote remains in the original story paragraph');
  assert.ok(story.includes('class="mp-signature">Felipe</p>'), 'Story retains the personal signature');
  assert.ok(!story.includes('What matters here') && !story.includes('Still taking shape.'), 'Remove the old checklist and generic conclusion');
  const css = await readFile(path.join(output, 'assets/site.css'), 'utf8');
  for (const color of ['#E2C4A6', '#56352D', '#2A3244', '#E2E9DF', '#164939']) assert.ok(css.includes(color));
  assert.ok(!css.includes('mp-:is'), 'Class names were preserved');
  assert.ok(!css.includes('@import'), 'Fonts are local');
  assert.ok(!css.includes('display=swap'), 'No truncated external font declaration');
  assert.match(css, /prefers-reduced-motion/u);
  assert.ok(css.includes('.mp-story-text{max-width:600px}'), 'Story keeps its readable column width without the sidebar');
  assert.match(css, /\.mp-width\{width:100%;max-width:none;/u, 'Page sections must span the available window');
  assert.ok(!css.includes('max-width:1120px'), 'No fixed desktop page-width cap');
  assert.match(css, /padding-left:max\(44px,calc\(\(100% - 1200px\)\/2\)\)/u, 'Full-bleed sections use the wider 1200px centered content measure');
  assert.match(css, /padding-right:max\(44px,calc\(\(100% - 1200px\)\/2\)\)/u, 'Content stays centered with symmetric gutters');
  assert.match(css, /\.mp-flow,#mp-product-site \.mp-footer\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\);gap:30px\}/u, 'Feature and footer columns share the same desktop grid');
  const files = [];
  async function walk(dir) { for (const f of await readdir(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) await walk(p); else files.push(p); } }
  await walk(output);
  assert.ok(files.every(f => !/\.env|\.sql|\.sqlite|\.dump|\.pem|\.key|node_modules/iu.test(f)));
  for (const file of files.filter(f => f.endsWith('.js') && !f.includes(`${path.sep}account${path.sep}`) && !f.includes(`${path.sep}support${path.sep}`))) {
    const source = await readFile(file, 'utf8');
    assert.ok(!/fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|window\.openai|EXPO_PUBLIC|@clerk|\/v1\//u.test(source), `Runtime isolation: ${file}`);
    execFileSync(process.execPath, ['--check', file]);
  }
  assert.ok((await stat(path.join(output, 'assets/fonts/Archivo-OFL.txt'))).size > 1000);
  assert.ok((await stat(path.join(output, 'assets/fonts/IBM-Plex-Mono-OFL.txt'))).size > 1000);
  assert.ok((await stat(path.join(output, 'assets/icons-LICENSE'))).size > 500);
  assert.ok((await stat(path.join(output, '404.html'))).size > 1000);
  assert.ok(!files.some(f => f.startsWith(path.join(root, 'src'))));
});
