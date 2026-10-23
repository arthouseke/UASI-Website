'use client';

import { Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import PeoplePicker from './PeoplePicker';
import type { CastRow, CrewRow, FilmDraftApi } from './useFilmDraft';
import { card, cardTitle, cardHint, lbl, inp, TEXT, ACCENT } from './wizardStyles';
import { Checkbox } from '@/components/ui/Selection';
import { CrewRolePicker } from '@/components/admin/CrewRolePicker';
import { token, alpha, control, font, radius } from '@/lib/tokens';

function RowCard({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '3fr 3fr 1fr auto', gap: 10, alignItems: 'center', padding: '12px 0', borderBottom: `1px solid ${alpha(token.text, 0.06)}` }}>
      {children}
    </div>
  );
}

function EmptyState() {
  return (
    <div style={{ fontSize: 12, color: alpha(token.text, 0.35), padding: '16px 2px' }}>
      Everyone is searchable by name. If a person doesn’t exist yet, we create them when you save.
    </div>
  );
}

export function CastEditor({ w }: { w: FilmDraftApi }) {
  const cast = w.cast;
  const setCast = w.setCast;

  const update = (i: number, patch: Partial<CastRow>) => {
    const next = cast.map((c, idx) => (idx === i ? { ...c, ...patch } : c));
    setCast(next);
  };

  const add = () => setCast([...cast, { name: '', character_name: '', billing_order: cast.length }]);
  const remove = (i: number) => setCast(cast.filter((_, idx) => idx !== i));

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= cast.length) return;
    const next = [...cast];
    const tmp = next[i]; next[i] = next[j]; next[j] = tmp;
    setCast(next.map((c, idx) => ({ ...c, billing_order: idx })));
  };

  return (
    <div style={card}>
      <div style={cardTitle}>Cast</div>
      <div style={cardHint}>Actors / on-screen talent, in billing order. Auto-saves. A documentary or cast-less film can skip this with the toggle below.</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, padding: '10px 12px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.06)}`, borderRadius: radius.md }}>
        <Checkbox checked={w.noFormalCast} onChange={w.setNoFormalCast} />
        <span style={{ fontSize: 12, color: alpha(token.text, 0.65), lineHeight: 1.4 }}>This film has <strong style={{ color: TEXT }}>no formal cast</strong> (documentary, experimental, or cast-less work)</span>
      </div>
      {cast.length === 0 && <EmptyState />}
      {cast.map((c, i) => (
        <RowCard key={i}>
          <div>
            <label style={lbl}>Name *</label>
            <PeoplePicker value={c.name} onChange={(name) => update(i, { name })} placeholder="Actor name" />
          </div>
          <div>
            <label style={lbl}>Character</label>
            <input type="text" value={c.character_name} onChange={(e) => update(i, { character_name: e.target.value })} placeholder="Character" style={inp} />
          </div>
          <div>
            <label style={lbl}>Order</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input type="number" value={c.billing_order} onChange={(e) => update(i, { billing_order: Number(e.target.value) || 0 })} style={{ ...inp, width: 64 }} />
              <button onClick={() => move(i, -1)} style={{ background: 'none', border: 'none', color: alpha(token.text, 0.5), cursor: 'pointer', padding: 2 }}><ChevronUp size={14} /></button>
              <button onClick={() => move(i, 1)} style={{ background: 'none', border: 'none', color: alpha(token.text, 0.5), cursor: 'pointer', padding: 2 }}><ChevronDown size={14} /></button>
            </div>
          </div>
          <button onClick={() => remove(i)} style={{ background: 'none', border: 'none', color: control.danger, cursor: 'pointer', padding: 4 }} aria-label="Remove"><Trash2 size={15} /></button>
        </RowCard>
      ))}
      <button onClick={add} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 14, background: 'none', border: 'none', color: ACCENT, cursor: 'pointer', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body, padding: 0 }}>
        <Plus size={13} /> Add cast member
      </button>
    </div>
  );
}

export function CrewEditor({ w }: { w: FilmDraftApi }) {
  const crew = w.crew;
  const setCrew = w.setCrew;

  const update = (i: number, patch: Partial<CrewRow>) => {
    const next = crew.map((c, idx) => (idx === i ? { ...c, ...patch } : c));
    setCrew(next);
  };

  const add = () => setCrew([...crew, { name: '', role: '' }]);
  const remove = (i: number) => setCrew(crew.filter((_, idx) => idx !== i));

  return (
    <div style={card}>
      <div style={cardTitle}>Crew</div>
      <div style={cardHint}>Director, writer, DOF — anyone behind the camera. Auto-saves.</div>
      {crew.length === 0 && <EmptyState />}
      {crew.map((c, i) => (
        <RowCard key={i}>
          <div>
            <label style={lbl}>Name *</label>
            <PeoplePicker value={c.name} onChange={(name) => update(i, { name })} placeholder="Crewmember name" />
          </div>
          <div>
            <label style={lbl}>Role *</label>
            <CrewRolePicker compact value={c.role} onChange={(role) => update(i, { role })} ariaLabel="Crew role" />
          </div>
          <div />
          <button onClick={() => remove(i)} style={{ background: 'none', border: 'none', color: control.danger, cursor: 'pointer', padding: 4 }} aria-label="Remove"><Trash2 size={15} /></button>
        </RowCard>
      ))}
      <button onClick={add} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 14, background: 'none', border: 'none', color: ACCENT, cursor: 'pointer', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700, fontFamily: font.body, padding: 0 }}>
        <Plus size={13} /> Add crew member
      </button>
      {!w.directorPresent && (
        <div style={{ marginTop: 12, fontSize: 11, color: ACCENT }}>
          A crew member with the role "Director" is required before you can finish.
        </div>
      )}

    </div>
  );
}

