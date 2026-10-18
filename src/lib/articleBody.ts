// Body ⇄ HTML bridge for editorial content.
// `articles.body` / `newsletter_issues.body` are JSONB string arrays of HTML
// blocks — each element is one top-level HTML node. Kept dependency-free so the
// public reader can use it without pulling the Tiptap editor into its bundle.

/** Anything without a leading tag is plain text → wrap it in a paragraph. */
export function blocksToHtml(blocks: string[]): string {
  const list = normalizeBlocks(blocks);
  if (!list.length) return '<p></p>';
  return list.map((b) => {
    const t = (b || '').trim();
    if (!t) return '<p></p>';
    return t.startsWith('<') ? t : `<p>${t}</p>`;
  }).join('');
}

/** Editor HTML → blocks, keeping each top-level node intact (lists stay `<ul>`). */
export function htmlToBlocks(html: string): string[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return [];
  const blocks: string[] = [];
  root.childNodes.forEach((node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (!el.textContent?.trim()) return;
    blocks.push(el.outerHTML.trim());
  });
  return blocks;
}

/**
 * Back-compat: an earlier serializer flattened lists into bare `<li>` blocks.
 * Re-wrap consecutive orphan `<li>` runs so old articles still render and edit.
 */
export function normalizeBlocks(blocks: string[]): string[] {
  const out: string[] = [];
  let liRun: string[] = [];
  const flush = () => { if (liRun.length) { out.push(`<ul>${liRun.join('')}</ul>`); liRun = []; } };
  for (const b of blocks || []) {
    const t = (b || '').trim();
    if (/^<li[\s>]/i.test(t)) { liRun.push(t); continue; }
    flush();
    if (t) out.push(t);
  }
  flush();
  return out;
}

export function estimateReadTime(body: string[]): string {
  const text = (body || []).join(' ').replace(/<[^>]+>/g, ' ');
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 220))} min read`;
}
