'use client';

import { useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import UnderlineExtension from '@tiptap/extension-underline';
import LinkExtension from '@tiptap/extension-link';
import {
  Bold, Italic, Underline, Strikethrough, List as ListIcon, ListOrdered,
  Quote, Link2, Heading2, Heading3,
} from 'lucide-react';
import { alpha, font, radius, token } from '@/lib/tokens';
import { blocksToHtml, htmlToBlocks } from '@/lib/articleBody';
import { Modal } from './Modal';
import { TextField } from './Field';

// ─── Editor ──────────────────────────────────────────────────────────────────

export function RichTextEditor({ value, onChange, placeholder }: { value: string[]; onChange: (paras: string[]) => void; placeholder?: string }) {
  const [, setTick] = useState(0);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      UnderlineExtension,
      LinkExtension.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } }),
    ],
    content: blocksToHtml(value),
    onUpdate: ({ editor }) => onChange(htmlToBlocks(editor.getHTML())),
    onSelectionUpdate: () => setTick(t => t + 1),
    onTransaction: () => setTick(t => t + 1),
    editorProps: { attributes: { class: 'arthouse-prose' } },
  });

  if (!editor) return <div style={{ minHeight: 200, background: alpha(token.text, 0.02), borderRadius: radius.md }} />;

  const run = (fn: () => void) => { fn(); setTick(t => t + 1); };

  const openLink = () => {
    const href = editor.isActive('link') ? String(editor.getAttributes('link').href || '') : '';
    setLinkUrl(href || 'https://');
    setLinkOpen(true);
  };
  const applyLink = () => {
    const url = linkUrl.trim();
    if (url && url !== 'https://') editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    setLinkOpen(false);
    setTick(t => t + 1);
  };
  const removeLink = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkOpen(false);
    setTick(t => t + 1);
  };

  const btn = (icon: React.ReactNode, onClick: () => void, title: string, active = false) => (
    <button key={title} type="button" onMouseDown={e => e.preventDefault()} onClick={onClick} title={title}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, background: active ? alpha(token.apparatus, 0.55) : 'transparent', border: 'none', cursor: 'pointer', color: active ? token.text : token.muted, borderRadius: radius.md }}>
      {icon}
    </button>
  );

  return (
    <div style={{ border: `1px solid ${alpha(token.muted, 0.3)}`, borderRadius: radius.md, overflow: 'hidden', position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '6px 8px', background: alpha(token.text, 0.03), borderBottom: `1px solid ${alpha(token.text, 0.06)}`, flexWrap: 'wrap' }}>
        {btn(<Bold size={13} />, () => run(() => editor.chain().focus().toggleBold().run()), 'Bold', editor.isActive('bold'))}
        {btn(<Italic size={13} />, () => run(() => editor.chain().focus().toggleItalic().run()), 'Italic', editor.isActive('italic'))}
        {btn(<Underline size={13} />, () => run(() => editor.chain().focus().toggleUnderline().run()), 'Underline', editor.isActive('underline'))}
        {btn(<Strikethrough size={13} />, () => run(() => editor.chain().focus().toggleStrike().run()), 'Strikethrough', editor.isActive('strike'))}
        <span style={{ width: 1, height: 18, background: alpha(token.text, 0.1), margin: '0 4px' }} />
        {btn(<Heading2 size={13} />, () => run(() => editor.chain().focus().toggleHeading({ level: 2 }).run()), 'Heading', editor.isActive('heading', { level: 2 }))}
        {btn(<Heading3 size={13} />, () => run(() => editor.chain().focus().toggleHeading({ level: 3 }).run()), 'Sub-heading', editor.isActive('heading', { level: 3 }))}
        {btn(<Quote size={13} />, () => run(() => editor.chain().focus().toggleBlockquote().run()), 'Quote', editor.isActive('blockquote'))}
        {btn(<ListIcon size={13} />, () => run(() => editor.chain().focus().toggleBulletList().run()), 'Bullet list', editor.isActive('bulletList'))}
        {btn(<ListOrdered size={13} />, () => run(() => editor.chain().focus().toggleOrderedList().run()), 'Numbered list', editor.isActive('orderedList'))}
        <span style={{ width: 1, height: 18, background: alpha(token.text, 0.1), margin: '0 4px' }} />
        {btn(<Link2 size={13} />, openLink, 'Insert link', editor.isActive('link'))}
        {btn(<StyleReset />, () => run(() => editor.chain().focus().unsetAllMarks().run()), 'Clear formatting')}
      </div>
      <div style={{ position: 'relative' }}>
        <EditorContent editor={editor} />
        {editor.isEmpty && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', padding: '12px 14px', color: alpha(token.text, 0.25), fontSize: 13, fontFamily: font.body, lineHeight: 1.7 }}>
            {placeholder}
          </div>
        )}
      </div>
      <style>{`
        .arthouse-prose { min-height: 200px; max-height: 480px; overflow: auto; padding: 12px 14px; background: ${alpha(token.text, 0.02)}; color: ${token.muted}; font-size: 13px; font-family: ${font.body}; outline: none; line-height: 1.7; }
        .arthouse-prose:focus { outline: none; }
        .arthouse-prose p { margin: 0 0 10px; }
        .arthouse-prose h2 { font-family: ${font.display}; font-size: 17px; color: ${token.text}; margin: 18px 0 8px; letter-spacing: -0.01em; }
        .arthouse-prose h3 { font-family: ${font.display}; font-size: 15px; color: ${token.text}; margin: 16px 0 6px; }
        .arthouse-prose blockquote { border-left: 2px solid ${token.accent}; margin: 12px 0; padding: 4px 0 4px 14px; color: ${alpha(token.text, 0.7)}; font-style: italic; }
        .arthouse-prose ul, .arthouse-prose ol { margin: 0 0 10px; padding-left: 20px; }
        .arthouse-prose li { margin: 0 0 4px; }
        .arthouse-prose a { color: ${token.text}; text-decoration: underline; }
      `}</style>

      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title="Link"
        footer={<>
          {editor.isActive('link') && (
            <button type="button" onClick={removeLink} style={{ padding: '12px 22px', background: 'transparent', border: `1px solid ${token.accent}`, color: token.accent, fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', cursor: 'pointer', borderRadius: radius.md }}>Remove</button>
          )}
          <button type="button" onClick={applyLink} style={{ padding: '12px 22px', background: token.accent, border: `1px solid ${token.accent}`, color: token.bg, fontFamily: font.body, fontWeight: 700, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', cursor: 'pointer', borderRadius: radius.md }}>Apply</button>
        </>}>
        <TextField label="URL" value={linkUrl} onChange={setLinkUrl} placeholder="https://" autoFocus />
      </Modal>
    </div>
  );
}

/** Inline "clear formatting" glyph (no dedicated lucide icon in the old toolbar). */
function StyleReset() {
  return <span style={{ fontFamily: font.mono, fontSize: 12, lineHeight: 1 }}>Tx</span>;
}
