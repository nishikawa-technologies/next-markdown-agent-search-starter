import { expect, it } from 'vitest';
import { checkAgentCoverageIndex } from './checkAgentCoverageIndex.mjs';

const config = { locales: ['ja', 'en'], defaultLocale: 'ja', pageSlugs: ['index', 'company'], baseUrl: 'https://example.test' };
const base = config.baseUrl;
const routes = ['/', '/company/', '/en', '/en/company/', '/news/', '/en/news/', '/news/a/', '/company/financials/2026-03/', '/llms.txt', '/SPEC.md', '/agent-search-index.json'].map(path => base + path);

/** @param {string} id @param {string} path @param {string} sourceKind */
function row(id, path, sourceKind = 'page') {
  return { id, path, sourceKind, title: 'Sample', description: '', text: 'Synthetic only' };
}
function index() {
  return {
    version: 1,
    locales: {
      ja: [row('page:ja:index', '/'), row('page:ja:company', '/company/'), row('news:ja:a', '/news/a/', 'news'), row('financial:ja:2026-03', '/company/financials/2026-03/', 'financial')],
      en: [row('page:en:index', '/en/'), row('page:en:company', '/en/company/')],
    },
  };
}
it('accepts asymmetric news/financial locales and intentional exclusions', () => {
  expect(checkAgentCoverageIndex(index(), routes, config)).toEqual([]);
});
it('reports missing index page', () => {
  const input = index();
  input.locales.ja.shift();
  expect(checkAgentCoverageIndex(input, routes, config)).toContain('Missing index route: /');
});
it('reports missing registered sitemap route even if missing from index too', () => {
  const input = index();
  input.locales.ja.shift();
  expect(checkAgentCoverageIndex(input, routes.filter(url => url !== `${base}/`), config)).toContain('Missing registered sitemap route: /');
});
it('reports missing locale', () => {
  expect(checkAgentCoverageIndex({ version: 1, locales: { ja: index().locales.ja } }, routes, config)).toContain('Index: missing or invalid locale en.');
});
it('reports duplicate path and ID', () => {
  const input = index();
  input.locales.en.push(row('page:en:index', '/en/'));
  const failures = checkAgentCoverageIndex(input, routes, config);
  expect(failures).toContain('Index en item 3: duplicate path.');
  expect(failures).toContain('Index en item 3: duplicate ID.');
});
it('reports a stale extra index path', () => {
  const input = index();
  input.locales.en.push(row('news:en:old', '/en/news/old/', 'news'));
  expect(checkAgentCoverageIndex(input, routes, config)).toContain('Index en item 3: unexpected or noncanonical path.');
});
it('reports wrong locale and sourceKind', () => {
  const input = index();
  input.locales.en.push(row('news:en:a', '/news/a/', 'financial'));
  expect(checkAgentCoverageIndex(input, routes, config)).toContain('Index en item 3: route locale, ID or sourceKind mismatch.');
});
it('reports incorrect ID independently of path', () => {
  const input = index();
  input.locales.en[0] = row('page:en:wrong', '/en/');
  expect(checkAgentCoverageIndex(input, routes, config)).toContain('Index en item 1: route locale, ID or sourceKind mismatch.');
});
it('rejects malformed text and never prints it', () => {
  const input = index();
  input.locales.en[0] = { ...row('page:en:index', '/en/'), text: '  ' };
  expect(checkAgentCoverageIndex(input, routes, config)).toContain('Index en item 1: invalid entry schema.');
});
it('does not normalize an index missing trailing slash', () => {
  const input = index();
  input.locales.en[0] = row('page:en:index', '/en');
  expect(checkAgentCoverageIndex(input, routes, config)).toContain('Index en item 1: unexpected or noncanonical path.');
});
it('detects two sitemap aliases for the same canonical route', () => {
  expect(checkAgentCoverageIndex(index(), [...routes, `${base}/en/`], config)).toContain('Sitemap item 12: duplicate canonical path.');
});
it('rejects query, fragment, dot, encoded and foreign origin paths', () => {
  for (const bad of ['/news/a/?q=1', '/news/a/#anchor', '/news/../company/', '/news/%61/', '//company/']) {
    expect(checkAgentCoverageIndex(index(), [...routes, base + bad], config)).toContain('Sitemap item 12: unsupported or invalid route.');
  }
  expect(checkAgentCoverageIndex(index(), [...routes, 'https://external.test/company/'], config)).toContain('Sitemap item 12: unsupported or invalid route.');
});
it('excludes only exact discovery resources and news lists, not indexed copies', () => {
  const input = index();
  input.locales.ja.push(row('news:ja:index', '/news/', 'news'));
  expect(checkAgentCoverageIndex(input, routes, config)).toContain('Index ja item 5: unexpected or noncanonical path.');
});
it('fails closed on invalid schema and unsupported locale', () => {
  expect(checkAgentCoverageIndex({ version: 2 }, routes, config)).toEqual(['Invalid index version or locales.']);
  expect(checkAgentCoverageIndex({ ...index(), locales: { ...index().locales, fr: [] } }, routes, config)).toContain('Index: unexpected locale.');
});
it('rejects a base URL with a path', () => {
  expect(checkAgentCoverageIndex(index(), routes, { ...config, baseUrl: `${base}/subpath` })).toEqual(['Invalid coverage configuration.']);
});
it('rejects duplicate sitemap URL and a trailing slash base causing a double slash path', () => {
  expect(checkAgentCoverageIndex(index(), [...routes, `${base}/`], config)).toContain('Sitemap item 12: duplicate URL.');
  expect(checkAgentCoverageIndex(index(), routes.map(url => url.replace(base, `${base}/`)), { ...config, baseUrl: `${base}/` })).toContain('Sitemap item 1: unsupported or invalid route.');
});
