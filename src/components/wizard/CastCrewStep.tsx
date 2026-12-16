'use client';

import { Plus, Trash2, ChevronUp, ChevronDown, AlertCircle, Check, Loader2 } from 'lucide-react';
import PeoplePicker from './PeoplePicker';
import type { CastRow, CrewRow, FilmDraftApi } from './useFilmDraft';
import { card, cardTitle, cardHint, lbl, inp, TEXT, ACCENT } from './wizardStyles';
import { Checkbox } from '@/components/ui/Selection';
import { CrewRolePicker } from '@/components/admin/CrewRolePicker';
import { token, alpha, control, font, radius } from '@/lib/tokens';

// Cast + crew in one roster surface. Credits are first-class People rows:
// picking an existing person links by id, typing a new name creates that person
// on save (confirmed inline). Saves are serialized and reported, so a debounce
// can never silently drop a whole roster.

function Avatar({ name, linked }: { name: string; linked: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || '?';
  return (
    <span
      aria-hidden="true"
      style={{
        width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: linked ? alpha(token.apparatus, 0.16) : alpha(token.text, 0.06),
        border: `1px solid ${linked ? alpha(token.apparatus, 0.45) : alpha(token.text, 0.12)}`,
        color: linked ? token.apparatus : alpha(token.text, 0.7),
        fontFamily: font.mono, fontSize: 11, fontWeight: 600, letterSpacing: '0.04em',
      }}
    >
      {initials}
    </span>
  );
}

function SaveState({ status, error }: { status: FilmDraftApi['castCrewStatus']; error: string }) {
  const base: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: font.mono, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', minHeight: 20 };
  if (status === 'error') {
    return (
      <span role="alert" style={{ ...base, color: control.danger, textTransform: 'none', letterSpacing: 0, fontFamily: font.body, fontSize: 11 }}>
        <AlertCircle size={13} aria-hidden="true" /> {error || 'Cast & crew did not save.'}
      </span>
    );
  }
  if (status === 'saving') {
    return <span aria-live="polite" style={{ ...base, color: token.muted }}><Loader2 size={12} className="ah-spin" aria-hidden="true" /> Saving</span>;
  }
  if (status === 'saved') {
    return <span aria-live="polite" style={{ ...base, color: token.muted }}><Check size={12} color={token.apparatus} aria-hidden="true" /> Saved</span>;
  }
  return <span style={{ ...base, color: alpha(token.text, 0.5) }}>Auto-saves</span>;
}

function SectionHead({ title, count, hint, required }: { title: string; count: number; hint: string; required?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '4px 10px', margin: '0 0 6px' }}>
      <h3 style={{ margin: 0, fontFamily: font.body, fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase', color: TEXT, fontWeight: 700 }}>{title}</h3>
      <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{count}</span>
      {required && <span style={{ fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.muted }}>· {hint}</span>}
      {!required && <span style={{ fontSize: 11, color: token.muted }}>{hint}</span>}
    </div>
  );
}

function iconBtn(): React.CSSProperties {
  return {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: 26, height: 26, background: 'transparent', border: 'none',
    color: alpha(token.text, 0.55), cursor: 'pointer', borderRadius: radius.md,
  };
}

function AddRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={e => { e.currentTarget.style.borderColor = alpha(token.apparatus, 0.7); }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = control.fieldBorder; }}
      onFocus={e => { e.currentTarget.style.borderColor = alpha(token.apparatus, 0.7); }}
      onBlur={e => { e.currentTarget.style.borderColor = control.fieldBorder; }}
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, width: '100%', minHeight: 40, marginTop: 14, padding: '10px 14px', background: 'transparent', border: `1px dashed ${control.fieldBorder}`, borderRadius: radius.md, color: TEXT, cursor: 'pointer', fontFamily: font.body, fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 600 }}
    >
      <Plus size={13} aria-hidden="true" /> {label}
    </button>
  );
}

function RowShell({ children, onRemove, removeLabel, index, total, onMove }: {
  children: React.ReactNode;
  onRemove: () => void;
  removeLabel: string;
  index: number;
  total: number;
  onMove: (dir: -1 | 1) => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 0', borderBottom: `1px solid ${alpha(token.text, 0.07)}` }}>
      {children}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
        <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move up" style={{ ...iconBtn(), opacity: index === 0 ? 0.3 : 1, cursor: index === 0 ? 'default' : 'pointer' }}>
          <ChevronUp size={14} aria-hidden="true" />
        </button>
        <span style={{ fontFamily: font.mono, fontSize: 9, color: token.muted }}>{index + 1}</span>
        <button type="button" onClick={() => onMove(1)} disabled={index === total - 1} aria-label="Move down" style={{ ...iconBtn(), opacity: index === total - 1 ? 0.3 : 1, cursor: index === total - 1 ? 'default' : 'pointer' }}>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
      <button type="button" onClick={onRemove} aria-label={removeLabel} style={{ ...iconBtn(), color: control.danger, flexShrink: 0 }}>
        <Trash2 size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export default function CastCrewStep({ w }: { w: FilmDraftApi }) {
  const cast = w.cast;
  const crew = w.crew;

  const updateCast = (i: number, patch: Partial<CastRow>) => {
    w.setCast(cast.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
  };
  const updateCrew = (i: number, patch: Partial<CrewRow>) => {
    w.setCrew(crew.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
  };

  const moveCast = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= cast.length) return;
    const next = [...cast];
    const tmp = next[i]; next[i] = next[j]; next[j] = tmp;
    w.setCast(next.map((c, idx) => ({ ...c, billing_order: idx })));
  };
  const moveCrew = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= crew.length) return;
    const next = [...crew];
    const tmp = next[i]; next[i] = next[j]; next[j] = tmp;
    w.setCrew(next);
  };

  const fields = 'ah-cc-fields';

  return (
    <div style={card}>
      <style>{`
        .ah-cc-fields { display: grid; grid-template-columns: 1fr; gap: 10px; flex: 1; min-width: 0; }
        @media (min-width: 768px) {
          .ah-cc-fields { grid-template-columns: 1.4fr 1.1fr; }
        }
      `}</style>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 4 }}>
        <div>
          <div style={cardTitle}>Cast &amp; Crew</div>
          <div style={{ ...cardHint, marginBottom: 0 }}>
            Search People, or type a new name. New people are created when the roster saves.
          </div>
        </div>
        <SaveState status={w.castCrewStatus} error={w.castCrewError} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '16px 0 22px', padding: '10px 12px', background: alpha(token.text, 0.02), border: `1px solid ${alpha(token.text, 0.07)}`, borderRadius: radius.md }}>
        <Checkbox checked={w.noFormalCast} onChange={w.setNoFormalCast} />
        <span style={{ fontSize: 12, color: alpha(token.text, 0.75), lineHeight: 1.4 }}>
          This film has <strong style={{ color: TEXT }}>no formal cast</strong> (documentary, experimental, or cast-less work)
        </span>
      </div>

      <SectionHead title="Cast" count={cast.length} hint="In billing order" />
      {cast.length === 0 ? (
        <div style={{ fontSize: 12, color: token.muted, padding: '10px 0 0' }}>
          No cast yet. Add the first credited performer below.
        </div>
      ) : cast.map((row, i) => (
        <RowShell
          key={i}
          index={i}
          total={cast.length}
          onMove={(dir) => moveCast(i, dir)}
          onRemove={() => w.setCast(cast.filter((_, idx) => idx !== i))}
          removeLabel={`Remove ${row.name || 'cast member'}`}
        >
          <Avatar name={row.name} linked={!!row.person_id} />
          <div className={fields}>
            <div>
              <label style={lbl}>Name <span style={{ color: ACCENT }} aria-hidden="true">*</span></label>
              <PeoplePicker
                value={row.name}
                personId={row.person_id ?? null}
                onChange={(name) => updateCast(i, { name, person_id: null })}
                // Typing already clears the link in `onChange`; a second update
                // derived from the same render would undo the typed name.
                onPick={(person) => { if (person) updateCast(i, { person_id: person.id, name: person.name }); }}
                placeholder="Actor name"
                ariaLabel={`Cast ${i + 1} name`}
              />
            </div>
            <div>
              <label style={lbl}>Character</label>
              <input
                type="text"
                value={row.character_name}
                onChange={(e) => updateCast(i, { character_name: e.target.value })}
                placeholder="Character"
                aria-label={`Cast ${i + 1} character`}
                style={inp}
              />
            </div>
          </div>
        </RowShell>
      ))}
      <AddRow label="Add cast member" onClick={() => w.setCast([...cast, { person_id: null, name: '', character_name: '', billing_order: cast.length }])} />

      <div style={{ height: 1, background: alpha(token.text, 0.07), margin: '26px 0 20px' }} />

      <SectionHead title="Crew" count={crew.length} hint="Director required" required />
      {crew.length === 0 ? (
        <div style={{ fontSize: 12, color: token.muted, padding: '10px 0 0' }}>
          No crew yet. Start with the director.
        </div>
      ) : crew.map((row, i) => (
        <RowShell
          key={i}
          index={i}
          total={crew.length}
          onMove={(dir) => moveCrew(i, dir)}
          onRemove={() => w.setCrew(crew.filter((_, idx) => idx !== i))}
          removeLabel={`Remove ${row.name || 'crew member'}`}
        >
          <Avatar name={row.name} linked={!!row.person_id} />
          <div className={fields}>
            <div>
              <label style={lbl}>Name <span style={{ color: ACCENT }} aria-hidden="true">*</span></label>
              <PeoplePicker
                value={row.name}
                personId={row.person_id ?? null}
                onChange={(name) => updateCrew(i, { name, person_id: null })}
                onPick={(person) => { if (person) updateCrew(i, { person_id: person.id, name: person.name }); }}
                placeholder="Crew member name"
                ariaLabel={`Crew ${i + 1} name`}
              />
            </div>
            <div>
              <label style={lbl}>Role <span style={{ color: ACCENT }} aria-hidden="true">*</span></label>
              <CrewRolePicker compact value={row.role} onChange={(role) => updateCrew(i, { role })} ariaLabel={`Crew ${i + 1} role`} />
              {row.name.trim() && !row.role.trim() && (
                // The cast/crew API drops crew rows without a role, so say so
                // here rather than letting a credit disappear on save.
                <div style={{ marginTop: 5, fontSize: 11, lineHeight: 1.4, color: control.danger }}>
                  Pick a role. Credits without one are not saved.
                </div>
              )}
            </div>
          </div>
        </RowShell>
      ))}
      {/* Only the very first crew row defaults to Director (the canonical role
          key, not the lowercase legacy string); every later row starts blank so
          a producer or editor never arrives pre-labelled "Director". */}
      <AddRow label="Add crew member" onClick={() => w.setCrew([...crew, { person_id: null, name: '', role: crew.length === 0 ? 'Director' : '' }])} />

      {!w.directorPresent && (
        <div style={{ marginTop: 14, fontSize: 12, color: control.danger, lineHeight: 1.45 }}>
          A crew member with the role &ldquo;Director&rdquo; is required before you can finish.
        </div>
      )}
    </div>
  );
}
