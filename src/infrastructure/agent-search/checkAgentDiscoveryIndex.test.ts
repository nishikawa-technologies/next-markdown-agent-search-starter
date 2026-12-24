import { describe, expect, it } from 'vitest';
import { checkAgentDiscoveryIndex } from './checkAgentDiscoveryIndex';

function index(ja: string, en: string) {
  return {
    version: 1,
    locales: {
      ja: [{ path: '/product/', text: ja }],
      en: [{ path: '/product/', text: en }],
    },
  };
}

const config = {
  checks: [{ locale: 'ja', path: '/product/', required: ['25 MB'], forbidden: ['10 MB'] }],
};

describe('checkAgentDiscoveryIndex', () => {
  it('passes updated values and normalizes whitespace', () => {
    expect(checkAgentDiscoveryIndex(index('上限 25\n MB', 'Limit 10 MB'), config)).toEqual([]);
  });
  it('detects numerical changes not reflected in the index', () => {
    expect(checkAgentDiscoveryIndex(index('上限 10 MB', 'Limit 25 MB'), config))
      .toEqual(['Check 1: required phrase 1 missing.', 'Check 1: forbidden phrase 1 still present.']);
  });
  it('detects old values remaining beside new values', () => {
    expect(checkAgentDiscoveryIndex(index('25 MB (old 10 MB)', 'Limit 25 MB'), config))
      .toEqual(['Check 1: forbidden phrase 1 still present.']);
  });
  it('detects missing indexed values and does not match another locale with the same path', () => {
    expect(checkAgentDiscoveryIndex(index('上限なし', 'Limit 25 MB'), config))
      .toEqual(['Check 1: required phrase 1 missing.']);
  });
  it('fails closed for absent or duplicate paths and invalid config', () => {
    const duplicate = { version: 1, locales: { ja: [{ path: '/product/', text: '25 MB' }, { path: '/product/', text: '25 MB' }] } };
    expect(checkAgentDiscoveryIndex(duplicate, config)).not.toEqual([]);
    expect(checkAgentDiscoveryIndex({ version: 1, locales: { ja: [] } }, config)).not.toEqual([]);
    expect(checkAgentDiscoveryIndex(index('25 MB', '25 MB'), { checks: [] })).not.toEqual([]);
    expect(checkAgentDiscoveryIndex(index('25 MB', '25 MB'), { checks: [{ locale: 'ja', path: '/product/', required: [' '] }] })).not.toEqual([]);
  });
});
