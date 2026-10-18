'use client';

import { Check } from 'lucide-react';
import type { FilmDraftApi, DistributionState } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, inp, lbl, Field, ACCENT, TEXT, MUTED } from './wizardStyles';
import { TagInput } from '@/components/ui/TagInput';
import { palette as p, control, alpha } from '@/lib/tokens';

const MODELS: { key: DistributionState['model']; title: string; desc: string; availability: string }[] = [
  { key: 'free', title: 'Free', desc: 'Available to every member of Arthouse, immediately.', availability: 'free' },
  { key: 'subscription', title: 'Direct to streaming', desc: 'In the subscription library for all members.', availability: 'subscription' },
  { key: 'rental', title: 'Rental only', desc: 'Rentable only. Never enters the library.', availability: 'rental' },
  { key: 'premiere', title: 'Premiere', desc: 'Rental first, then drops to the streaming library on a set date.', availability: 'rental' },
];

const COMMON_COUNTRIES = [
  'Kenya', 'Nigeria', 'South Africa', 'Ghana', 'Tanzania', 'Uganda', 'Egypt', 'Ethiopia',
  'Morocco', 'Senegal', 'United States', 'United Kingdom', 'France', 'Germany', 'India',
];

export function DistributionCard({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        textAlign: 'left', padding: '16px 18px', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif",
        background: selected ? alpha(p.protest, 0.12) : 'rgba(255,255,255,0.02)',
        border: `1px solid ${selected ? ACCENT : alpha(MUTED, 0.3)}`,
        borderRadius: 8, color: TEXT, display: 'flex', flexDirection: 'column', gap: 8,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 14 }}>{children}</div>
    </button>
  );
}

export default function DistributionStep({ w }: { w: FilmDraftApi }) {
  const dist = w.distribution;
  const set = (patch: Partial<DistributionState>) => w.setDistributionPatch(patch);

  const addCommon = (name: string) => {
    if (!dist.countries.includes(name)) set({ countries: [...dist.countries, name] });
  };

  return (
    <div style={card}>
      <div style={cardTitle}>Distribution</div>
      <div style={cardHint}>How people access the film once it’s live, and where / when it is authorised.</div>

      <div style={grid}>
        {MODELS.map(m => (
          <DistributionCard
            key={m.key}
            selected={dist.model === m.key}
            onSelect={() => m.key === 'premiere'
              ? set({ model: m.key, releaseMode: 'now', releaseAt: '' })
              : set({ model: m.key })}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{m.title}</span>
              {dist.model === m.key && <Check size={16} color={p.protest} />}
            </div>
            <div style={{ fontSize: 11, color: alpha(TEXT, 0.45), lineHeight: 1.5 }}>{m.desc}</div>
          </DistributionCard>
        ))}
      </div>

      {dist.model === 'premiere' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 16, padding: '16px', background: alpha(MUTED, 0.08), border: `1px solid ${ACCENT}`, borderRadius: 8 }}>
          <Field label="Premiere window (rental) starts">
            <input type="datetime-local" value={dist.premiereDate} onChange={(e) => set({ premiereDate: e.target.value })} style={inp} />
          </Field>
          <Field label="Drops to streaming">
            <input type="datetime-local" value={dist.streamingDate} onChange={(e) => set({ streamingDate: e.target.value })} style={inp} />
            <div style={{ fontSize: 10, color: alpha(TEXT, 0.3), marginTop: 4 }}>Members get an exclusive rental window; then it joins the library at this time.</div>
          </Field>
        </div>
      )}

      <div style={{ marginTop: 28 }}>
        <TagInput
          label="Countries of distribution"
          value={dist.countries}
          onChange={(v) => set({ countries: v })}
          placeholder="Type a country and press Enter — comma-separated works too"
          hint={dist.countries.length === 0 ? 'Worldwide, unless you list specific countries below.' : undefined}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {COMMON_COUNTRIES.filter(c => !dist.countries.includes(c)).slice(0, 12).map(c => (
            <button key={c} onClick={() => addCommon(c)} style={{ padding: '4px 10px', background: alpha(MUTED, 0.06), border: `1px solid ${alpha(MUTED,0.3)}`, color: alpha(TEXT, 0.6), cursor: 'pointer', fontSize: 10, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 999 }}>+ {c}</button>
          ))}
        </div>
      </div>

      {dist.model !== 'premiere' && (
        <div style={{ marginTop: 28 }}>
          <label style={lbl}>Release</label>
          <div style={{ fontSize: 11, color: alpha(TEXT, 0.45), marginBottom: 12, lineHeight: 1.5 }}>
            {w.mode === 'creator' && !w.isEdit
              ? 'Pick when the film should go live once it is approved — a submitted film stays invisible to the public until an admin releases it.'
              : 'Decide when the film becomes publicly visible. Scheduled films stay hidden until their release time passes.'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <DistributionCard selected={dist.releaseMode === 'now'} onSelect={() => set({ releaseMode: 'now', releaseAt: '' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Publish now</span>
                {dist.releaseMode === 'now' && <Check size={16} color={p.protest} />}
              </div>
              <div style={{ fontSize: 11, color: alpha(TEXT, 0.45) }}>Live immediately.</div>
            </DistributionCard>
            <DistributionCard selected={dist.releaseMode === 'schedule'} onSelect={() => set({ releaseMode: 'schedule' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Schedule</span>
                {dist.releaseMode === 'schedule' && <Check size={16} color={p.protest} />}
              </div>
              <div style={{ fontSize: 11, color: alpha(TEXT, 0.45) }}>Goes live at a set time.</div>
            </DistributionCard>
            <DistributionCard selected={dist.releaseMode === 'unreleased'} onSelect={() => set({ releaseMode: 'unreleased', releaseAt: '' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Not yet</span>
                {dist.releaseMode === 'unreleased' && <Check size={16} color={p.protest} />}
              </div>
              <div style={{ fontSize: 11, color: alpha(TEXT, 0.45) }}>Approved but unpublished.</div>
            </DistributionCard>
          </div>
          {dist.releaseMode === 'schedule' && (
            <div style={{ marginTop: 12 }}>
              <Field label="Release date and time">
                <input
                  type="datetime-local"
                  value={dist.releaseAt}
                  onChange={(e) => set({ releaseAt: e.target.value })}
                  style={inp}
                />
                <div style={{ fontSize: 10, color: alpha(TEXT, 0.3), marginTop: 4 }}>
                  The film stays invisible to the public until this moment, then appears automatically.
                </div>
              </Field>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
