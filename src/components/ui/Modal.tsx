import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { alpha, control, font, radius, token } from '@/lib/tokens';
import { Button } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}

/** Accessible modal — ESC, overlay click, focus on close, role=dialog. */
export function Modal({ open, onClose, title, children, footer, wide }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="presentation"
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)' }}
    >
      <div
        ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title || 'Dialog'}
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: wide ? 720 : 480, maxHeight: '90vh', overflowY: 'auto', background: token.surface, border: `1px solid ${control.fieldBorder}`, borderRadius: radius.sharp, boxShadow: '0 30px 80px rgba(0,0,0,0.5)', padding: 28, outline: 'none', position: 'relative' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          {title && <div style={{ fontFamily: font.display, fontWeight: 800, fontSize: 20, letterSpacing: '-0.02em', color: token.text, textTransform: 'uppercase' }}>{title}</div>}
          <button onClick={onClose} aria-label="Close" style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: token.muted, display: 'flex', padding: 4 }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ color: token.text }}>{children}</div>
        {footer && <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 24, borderTop: `1px solid ${alpha('#9BA0AC', 0.18)}`, paddingTop: 18 }}>{footer}</div>}
      </div>
    </div>
  );
}

/** Tiny confirm modal helper. */
export function ConfirmModal({ open, title, message, confirmLabel, cancelLabel, onConfirm, onCancel, busy }: { open: boolean; title: string; message: string; confirmLabel?: string; cancelLabel?: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  return (
    <Modal open={open} onClose={onCancel} title={title}
      footer={<>
        <Button variant="secondary" onClick={onCancel}>{cancelLabel || 'Cancel'}</Button>
        <Button variant="danger" onClick={onConfirm} loading={busy}>{confirmLabel || 'Confirm'}</Button>
      </>}>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'rgba(237,230,214,0.7)' }}>{message}</p>
    </Modal>
  );
}