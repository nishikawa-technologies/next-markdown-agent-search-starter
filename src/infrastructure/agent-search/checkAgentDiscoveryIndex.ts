function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function isPhraseList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string' && normalize(item).length > 0);
}

/** Check explicitly configured literal expectations, not AI/search ranking or factual accuracy. */
export function checkAgentDiscoveryIndex(index: unknown, config: unknown): string[] {
  if (!isObject(index) || index.version !== 1 || !isObject(index.locales)) {
    return ['Invalid index version or locales.'];
  }
  if (!isObject(config) || !Array.isArray(config.checks) || config.checks.length === 0) {
    return ['Expected a nonempty checks array.'];
  }

  const failures: string[] = [];
  for (const [i, check] of config.checks.entries()) {
    const label = `Check ${i + 1}`;
    if (
      !isObject(check)
      || typeof check.locale !== 'string' || !check.locale
      || typeof check.path !== 'string' || !check.path.startsWith('/') || !check.path.endsWith('/')
      || !isPhraseList(check.required) || check.required.length === 0
      || (check.forbidden !== undefined && !isPhraseList(check.forbidden))
    ) {
      failures.push(`${label}: invalid configuration.`);
      continue;
    }

    const entries = Object.hasOwn(index.locales, check.locale) ? index.locales[check.locale] : undefined;
    if (!Array.isArray(entries)) {
      failures.push(`${label}: locale missing from index.`);
      continue;
    }

    const matching = entries.filter(entry => isObject(entry) && entry.path === check.path);
    if (matching.length !== 1 || !isObject(matching[0]) || typeof matching[0].text !== 'string') {
      failures.push(`${label}: expected exactly one entry with this path and text in this locale.`);
      continue;
    }

    const text = normalize(matching[0].text);
    for (const [j, phrase] of check.required.entries()) {
      if (!text.includes(normalize(phrase))) {
        failures.push(`${label}: required phrase ${j + 1} missing.`);
      }
    }
    if (isPhraseList(check.forbidden)) {
      for (const [j, phrase] of check.forbidden.entries()) {
        if (text.includes(normalize(phrase))) {
          failures.push(`${label}: forbidden phrase ${j + 1} still present.`);
        }
      }
    }
  }
  return failures;
}
