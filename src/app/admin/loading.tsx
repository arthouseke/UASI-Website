import { token, radius } from '@/lib/tokens';

export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-label="Loading admin" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 0' }}>
      <div style={{ height: 28, width: 240, background: token.surface, borderRadius: radius.md }} />
      {[0, 1, 2, 3, 4, 5].map(i => (
        <div key={i} style={{ height: 52, background: token.surface, borderRadius: radius.md, opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  );
}
