import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import sitemap from '../src/app/sitemap';
import { checkAgentCoverageIndex } from '../src/infrastructure/agent-search/checkAgentCoverageIndex.mjs';
import { SITE_PAGE_SLUGS } from '../src/presentation/content/sitePages';
import { AppConfig } from '../src/utils/AppConfig';
import { getBaseUrl } from '../src/utils/Helpers';

async function main() {
  const baseUrl = getBaseUrl();
  const base = new URL(baseUrl);
  // The current sitemap concatenates this base directly with absolute paths.
  if (!['http:', 'https:'].includes(base.protocol) || base.pathname !== '/'
    || base.search || base.hash || base.username || base.password || baseUrl.endsWith('/')) {
    console.error('[agent-coverage-check] Expected a site origin without a trailing slash or path.');
    process.exitCode = 1;
    return;
  }
  const [index, entries] = await Promise.all([
    fs.readFile(path.join(process.cwd(), 'public', 'agent-search-index.json'), 'utf8').then(JSON.parse),
    sitemap(),
  ]);
  const failures = checkAgentCoverageIndex(index, entries.map(entry => entry.url), {
    locales: AppConfig.locales,
    defaultLocale: AppConfig.defaultLocale,
    pageSlugs: SITE_PAGE_SLUGS,
    baseUrl,
  });
  if (failures.length > 0) {
    failures.forEach(message => console.error(`[agent-coverage-check] ${message}`));
    process.exitCode = 1;
    return;
  }
  const count = Object.values(index.locales as Record<string, unknown[]>).reduce((sum, rows) => sum + rows.length, 0);
  console.log(`[agent-coverage-check] ${count} local index routes agree with the sitemap.`);
}

main().catch(() => {
  console.error('[agent-coverage-check] Unable to read the local index or enumerate the sitemap from content. Generate the index and fix invalid content/configuration first.');
  process.exitCode = 1;
});
