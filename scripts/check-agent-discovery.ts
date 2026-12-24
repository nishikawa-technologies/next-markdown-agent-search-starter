import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { checkAgentDiscoveryIndex } from '../src/infrastructure/agent-search/checkAgentDiscoveryIndex';

async function main() {
  const [index, config] = await Promise.all([
    fs.readFile(path.join(process.cwd(), 'public', 'agent-search-index.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(process.cwd(), 'agent-discovery-check.json'), 'utf8').then(JSON.parse),
  ]);
  const failures = checkAgentDiscoveryIndex(index, config);
  if (failures.length > 0) {
    failures.forEach(message => console.error(`[agent-discovery-check] ${message}`));
    process.exitCode = 1;
    return;
  }
  console.log('[agent-discovery-check] All configured literal expectations passed.');
}

main().catch(() => {
  console.error('[agent-discovery-check] Unable to read/parse index or configuration; generate the index first.');
  process.exitCode = 1;
});
