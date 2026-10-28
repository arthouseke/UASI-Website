'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import type { FilmDraftApi, DistributionState } from './useFilmDraft';
import { goLiveSummary } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, inp, lbl, Field, ACCENT, TEXT, MUTED } from './wizardStyles';
import { TagInput } from '@/components/ui/TagInput';
import { palette as p, alpha, font, token, radius } from '@/lib/tokens';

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

// Territory is three intentions, not one country list: worldwide, an include
// list, or an exclude list. Only the last two need a stored mode.
type Territory = 'worldwide' | 'include' | 'exclude';

const TERRITORY: { key: Territory; title: string; desc: string }[] = [
  { key: 'worldwide', title: 'Worldwide', desc: 'Every country, no restriction.' },
  { key: 'include', title: 'Only in…', desc: 'Publish to the countries you list.' },
  { key: 'exclude', title: 'Everywhere except…', desc: 'Everyone but the countries you list.' },
];

function availabilityLine(countries: string[], mode: 'include' | 'exclude'): string {
  const list = countries.filter(Boolean);
  if (list.length === 0) return 'Available worldwide.';
  const shown = list.length <= 4
    ? `${list.slice(0, -1).join(', ')}${list.length > 1 ? ' and ' : ''}${list[list.length - 1]}`
    : `${list.slice(0, 3).join(', ')} and ${list.length - 3} more`;
  return mode === 'exclude'
    ? `Available everywhere except ${shown}.`
    : `Available only in ${shown}.`;
}

export function DistributionCard({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        textAlign: 'left', padding: '16px 18px', cursor: 'pointer', fontFamily: font.body,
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
  // With no countries listed the film is worldwide, so the stored mode can't
  // tell us which card the user just pressed. Remember the intent locally until
  // a country lands in the list.
  const [emptyIntent, setEmptyIntent] = useState<Territory>('worldwide');
  const goLive = goLiveSummary(w);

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
            <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.5 }}>{m.desc}</div>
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
            <div style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>Members get an exclusive rental window; then it joins the library at this time.</div>
          </Field>
        </div>
      )}

      {/* Territory. `distribution_countries` could only ever say "these ones",
          which left the common "everywhere except X" unexpressible — so the list
          is now qualified by an explicit mode. An empty list still means
          worldwide in both modes, which keeps seeded data valid. */}
      <div style={{ marginTop: 28 }}>
        <label style={lbl}>Where it&rsquo;s available</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {TERRITORY.map(t => {
            const selected = t.key === 'worldwide'
              ? dist.countries.length === 0 && emptyIntent === 'worldwide'
              : dist.countries.length === 0
                ? emptyIntent === t.key
                : dist.countriesMode === t.key;
            return (
              <DistributionCard
                key={t.key}
                selected={selected}
                onSelect={() => {
                  setEmptyIntent(t.key);
                  if (t.key === 'worldwide') set({ countries: [], countriesMode: 'include' });
                  else set({ countriesMode: t.key });
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.title}</span>
                  {selected && <Check size={16} color={p.protest} />}
                </div>
                <div style={{ fontSize: 11, color: MUTED, lineHeight: 1.5 }}>{t.desc}</div>
              </DistributionCard>
            );
          })}
        </div>

        <div style={{ marginTop: 16 }}>
          <TagInput
            label={dist.countriesMode === 'exclude' ? 'Countries to leave out' : 'Countries'}
            value={dist.countries}
            onChange={(v) => set({ countries: v })}
            placeholder={dist.countriesMode === 'exclude'
              ? 'Type a country to exclude — comma-separated works too'
              : 'Type a country and press Enter — comma-separated works too'}
            hint={dist.countries.length === 0 ? 'Nothing listed, so the film is worldwide.' : undefined}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10 }}>
            {COMMON_COUNTRIES.filter(c => !dist.countries.includes(c)).slice(0, 12).map(c => (
              <button key={c} onClick={() => addCommon(c)} style={{ padding: '4px 10px', background: alpha(MUTED, 0.06), border: `1px solid ${alpha(MUTED,0.3)}`, color: alpha(TEXT, 0.6), cursor: 'pointer', fontSize: 10, fontFamily: font.body, borderRadius: 999 }}>{dist.countriesMode === 'exclude' ? '−' : '+'} {c}</button>
            ))}
            {dist.countries.length > 0 && (
              <button
                onClick={() => set({ countries: [] })}
                style={{ padding: '4px 10px', background: 'transparent', border: `1px solid ${alpha(MUTED, 0.3)}`, color: alpha(TEXT, 0.7), cursor: 'pointer', fontSize: 10, fontFamily: font.body, borderRadius: 999 }}
              >
                Clear — worldwide
              </button>
            )}
          </div>
          <div aria-live="polite" style={{ marginTop: 12, fontSize: 12, lineHeight: 1.5, color: alpha(TEXT, 0.78) }}>
            {availabilityLine(dist.countries, dist.countriesMode)}
          </div>
          <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.5, color: token.muted }}>
            Territory is recorded with the film. Playback isn&rsquo;t geo-gated yet — members everywhere can still watch it.
          </div>
        </div>
      </div>

      {dist.model !== 'premiere' && (
        <div style={{ marginTop: 28 }}>
          <label style={lbl}>Release</label>
          <div style={{ fontSize: 11, color: MUTED, marginBottom: 12, lineHeight: 1.5 }}>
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
              <div style={{ fontSize: 11, color: MUTED }}>Live immediately.</div>
            </DistributionCard>
            <DistributionCard selected={dist.releaseMode === 'schedule'} onSelect={() => set({ releaseMode: 'schedule' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Schedule</span>
                {dist.releaseMode === 'schedule' && <Check size={16} color={p.protest} />}
              </div>
              <div style={{ fontSize: 11, color: MUTED }}>Goes live at a set time.</div>
            </DistributionCard>
            <DistributionCard selected={dist.releaseMode === 'unreleased'} onSelect={() => set({ releaseMode: 'unreleased', releaseAt: '' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Not yet</span>
                {dist.releaseMode === 'unreleased' && <Check size={16} color={p.protest} />}
              </div>
              <div style={{ fontSize: 11, color: MUTED }}>Approved but unpublished.</div>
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
                <div style={{ fontSize: 10, color: MUTED, marginTop: 4 }}>
                  The film stays invisible to the public until this moment, then appears automatically.
                </div>
              </Field>
            </div>
          )}
        </div>
      )}

      {/* The same sentence Preview shows, so the release choice is explained
          where it is made and the two can never disagree. */}
      <div
        style={{
          marginTop: 28, padding: '14px 16px',
          background: alpha(token.text, 0.02),
          border: `1px solid ${alpha(token.text, 0.1)}`,
          borderLeft: `2px solid ${token.apparatus}`,
          borderRadius: radius.md,
        }}
      >
        <div style={{ fontFamily: font.mono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted, marginBottom: 6 }}>
          When it goes live
        </div>
        <div aria-live="polite" style={{ fontSize: 14, fontWeight: 700, color: TEXT, lineHeight: 1.35, marginBottom: 4 }}>
          {goLive.headline}
        </div>
        <div style={{ fontSize: 12, lineHeight: 1.55, color: alpha(TEXT, 0.72) }}>
          {goLive.detail}
        </div>
      </div>
    </div>
  );
}
