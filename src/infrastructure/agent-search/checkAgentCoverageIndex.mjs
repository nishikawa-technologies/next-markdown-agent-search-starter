/** Audit route identities exported by the local sitemap; not HTTP or semantic verification. */
/** @param {unknown} v @returns {v is Record<string, unknown>} */
function isObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * @typedef {{ locales: string[], defaultLocale: string, pageSlugs: readonly string[], baseUrl: string }} CoverageConfig
 * @typedef {{ locale: string, path: string, id: string, sourceKind: string }} Route
 */

/** @param {string} raw @param {CoverageConfig} config @returns {Route | 'excluded' | null} */
function sitemapRoute(raw, config) {
  const origin = config.baseUrl.replace(/\/$/, '');
  if (!raw.startsWith(`${origin}/`)) {
    return null;
  }
  const pathname = raw.slice(origin.length);
  // The sitemap has three non-page discovery resources.
  if (['/llms.txt', '/SPEC.md', '/agent-search-index.json'].includes(pathname)) {
    return 'excluded';
  }
  // Reject query, fragment, dot segments, percent encodings, slash duplication and other noncanonical paths.
  if (!/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$/.test(pathname)) {
    return null;
  }
  const parts = pathname.split('/').filter(Boolean);
  const first = parts[0];
  if (first === config.defaultLocale) {
    return null;
  }
  const locale = first && config.locales.includes(first) ? parts.shift() : config.defaultLocale;
  if (!locale) {
    return null;
  }
  const prefix = locale === config.defaultLocale ? '' : `/${locale}`;
  const path = `${prefix}/${parts.length > 0 ? `${parts.join('/')}/` : ''}`;
  // Existing sitemap emits "/en" for localized home while index uses "/en/".
  if (pathname !== path && !(parts.length === 0 && pathname === prefix)) {
    return null;
  }
  if (parts.length === 1 && parts[0] === 'news') {
    return 'excluded'; // Listing is not a news article.
  }
  if (parts.length === 0 && config.pageSlugs.includes('index')) {
    return { locale, path, sourceKind: 'page', id: `page:${locale}:index` };
  }
  if (parts.length === 1 && parts[0] && parts[0] !== 'index' && config.pageSlugs.includes(parts[0])) {
    return { locale, path, sourceKind: 'page', id: `page:${locale}:${parts[0]}` };
  }
  if (parts.length === 2 && parts[0] === 'news' && parts[1] && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[1]) && parts[1] !== 'index') {
    return { locale, path, sourceKind: 'news', id: `news:${locale}:${parts[1]}` };
  }
  if (parts.length === 3 && parts[0] === 'company' && parts[1] === 'financials' && parts[2] && /^\d{4}-\d{2}$/.test(parts[2])) {
    return { locale, path, sourceKind: 'financial', id: `financial:${locale}:${parts[2]}` };
  }
  return null;
}

/** @param {unknown} index @param {readonly string[]} urls @param {CoverageConfig} config @returns {string[]} */
export function checkAgentCoverageIndex(index, urls, config) {
  if (!/^https?:\/\/(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d{1,5})?\/?$/i.test(config.baseUrl)
    || config.locales.length === 0 || !config.locales.includes(config.defaultLocale)
    || new Set(config.locales).size !== config.locales.length || !config.pageSlugs.includes('index')
    || new Set(config.pageSlugs).size !== config.pageSlugs.length
    || config.locales.some(value => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
    || config.pageSlugs.some(value => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value === 'news' || config.locales.includes(value))) {
    return ['Invalid coverage configuration.'];
  }
  if (!isObject(index) || index.version !== 1 || !isObject(index.locales)) {
    return ['Invalid index version or locales.'];
  }

  /** @type {Map<string, Route>} */
  const expected = new Map();
  /** @type {Set<string>} */
  const observed = new Set();
  /** @type {Set<string>} */
  const ids = new Set();
  /** @type {Set<string>} */
  const seenUrls = new Set();
  /** @type {string[]} */
  const failures = [];
  for (const [i, url] of urls.entries()) {
    if (seenUrls.has(url)) {
      failures.push(`Sitemap item ${i + 1}: duplicate URL.`);
    }
    seenUrls.add(url);
    const route = sitemapRoute(url, config);
    if (route === 'excluded') {
      continue;
    }
    if (!route) {
      failures.push(`Sitemap item ${i + 1}: unsupported or invalid route.`);
      continue;
    }
    if (expected.has(route.path)) {
      failures.push(`Sitemap item ${i + 1}: duplicate canonical path.`);
    }
    expected.set(route.path, route);
  }
  // Static pages are registered independently of the index. Check the sitemap did not omit one.
  for (const locale of config.locales) {
    const prefix = locale === config.defaultLocale ? '' : `/${locale}`;
    for (const slug of config.pageSlugs) {
      const path = `${prefix}/${slug === 'index' ? '' : `${slug}/`}`;
      if (!expected.has(path)) {
        failures.push(`Missing registered sitemap route: ${path}`);
      }
    }
  }
  for (const locale of Object.keys(index.locales)) {
    if (!config.locales.includes(locale)) {
      failures.push('Index: unexpected locale.');
    }
  }
  for (const locale of config.locales) {
    const entries = Object.hasOwn(index.locales, locale) ? index.locales[locale] : undefined;
    if (!Array.isArray(entries)) {
      failures.push(`Index: missing or invalid locale ${locale}.`);
      continue;
    }
    for (const [i, entry] of entries.entries()) {
      const label = `Index ${locale} item ${i + 1}`;
      if (!isObject(entry) || typeof entry.path !== 'string' || typeof entry.id !== 'string'
        || typeof entry.title !== 'string' || !entry.title.trim()
        || typeof entry.description !== 'string' || typeof entry.text !== 'string' || !entry.text.trim()) {
        failures.push(`${label}: invalid entry schema.`);
        continue;
      }
      if (observed.has(entry.path)) {
        failures.push(`${label}: duplicate path.`);
      }
      if (ids.has(entry.id)) {
        failures.push(`${label}: duplicate ID.`);
      }
      observed.add(entry.path);
      ids.add(entry.id);
      const route = expected.get(entry.path);
      if (!route) {
        failures.push(`${label}: unexpected or noncanonical path.`);
        continue;
      }
      if (route.locale !== locale || route.id !== entry.id || route.sourceKind !== entry.sourceKind) {
        failures.push(`${label}: route locale, ID or sourceKind mismatch.`);
      }
    }
  }
  for (const route of expected.values()) {
    if (!observed.has(route.path)) {
      failures.push(`Missing index route: ${route.path}`);
    }
  }
  return failures;
}
