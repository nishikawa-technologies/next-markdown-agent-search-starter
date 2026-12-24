import { describe, expect, it } from 'vitest';
import { stripMarkdownForIndex } from './stripMarkdownForIndex';

describe('stripMarkdownForIndex', () => {
  it('removes code fences and headers', () => {
    const out = stripMarkdownForIndex(`# Hello

Some \`inline\`.

\`\`\`ts
ignored
\`\`\`

[link](/path)
`);

    expect(out).not.toContain('ignored');
    expect(out).not.toContain('#');
    expect(out).toContain('link');
    expect(out).toContain('inline');
  });

  it('preserves searchable API paths and literal environment-variable identifiers', () => {
    const out = stripMarkdownForIndex('Call `POST /api/agent/search` and set `NEXT_PUBLIC_CONTACT_FORM_EMBED_URL`.');
    expect(out).toContain('POST /api/agent/search');
    expect(out).toContain('NEXT_PUBLIC_CONTACT_FORM_EMBED_URL');
    expect(out).not.toContain('`');
  });

  it('preserves code punctuation but still strips ordinary emphasis and links', () => {
    const out = stripMarkdownForIndex('**bold** [_link_](/path) `a_b|c=<tag>*` and ``a`b``');
    expect(out).toContain('bold');
    expect(out).toContain('link');
    expect(out).toContain('a_b|c=<tag>*');
    expect(out).toContain('a`b');
    expect(out).not.toContain('/path');
  });

  it('does not confuse user content with internal placeholder text', () => {
    const out = stripMarkdownForIndex('SAZANAMICODETOKEN0END `foo_bar`');
    expect(out).toBe('SAZANAMICODETOKEN0END foo_bar');
  });
});
