'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import type { FilmDraftApi, DistributionState } from './useFilmDraft';
import { goLiveSummary } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, lbl, ACCENT, TEXT, MUTED } from './wizardStyles';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { CountryPicker } from '@/components/ui/CountryPicker';
import { palette as p, alpha, font, token, radius } from '@/lib/tokens';

const MODELS: { key: DistributionState['model']; title: string; desc: string; availability: string }[] = [
  { key: 'free', title: 'Free', desc: 'Available to every member of Arthouse, immediately.', availability: 'free' },
  { key: 'subscription', title: 'Direct to streaming', desc: 'In the subscription library for all members.', availability: 'subscription' },
  { key: 'rental', title: 'Rental only', desc: 'Rentable only. Never enters the library.', availability: 'rental' },
  { key: 'premiere', title: 'Premiere', desc: 'Rental first, then drops to the streaming library on a set date.', availability: 'rental' },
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
  // An empty list means worldwide in both modes, so "only in <nothing>" would
  // be a lie — say what actually happens instead.
  if (list.length === 0) return 'No countries listed, so this still means worldwide.';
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

  // Worldwide needs no list, so the country field only exists for the two
  // bounded intentions.
  const worldwide = dist.countries.length === 0 && emptyIntent === 'worldwide';
  const excluding = dist.countriesMode === 'exclude';

  return (
    <div style={card}>
      <style>{`
        .ah-dist-pair { display: grid; grid-template-columns: 1fr; gap: 14px; }
        @media (min-width: 768px) {
          .ah-dist-pair { grid-template-columns: 1fr 1fr; }
        }
      `}</style>
      <div style={cardTitle}>Distribution</div>
      <div style={cardHint}>How people watch the film once it is live, and where it is available.</div>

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
        <div className="ah-dist-pair" style={{ marginTop: 16, padding: '16px', background: alpha(MUTED, 0.08), border: `1px solid ${ACCENT}`, borderRadius: 8 }}>
          <DateTimeField
            label="Premiere window (rental) starts"
            value={dist.premiereDate}
            onChange={(next) => set({ premiereDate: next })}
          />
          <DateTimeField
            label="Drops to streaming"
            value={dist.streamingDate}
            onChange={(next) => set({ streamingDate: next })}
            hint="Members get an exclusive rental window; then it joins the library at this time."
          />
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

        {!worldwide && (
          <div style={{ marginTop: 16 }}>
            <CountryPicker
              label={excluding ? 'Countries to leave out' : 'Countries to publish in'}
              value={dist.countries}
              onChange={(next) => set({ countries: next })}
              prefix={excluding ? '−' : '+'}
              placeholder={excluding ? 'Search a country to exclude…' : 'Search a country to include…'}
              hint={dist.countries.length === 0
                ? excluding ? 'Nothing listed, so this still means worldwide.' : 'Add at least one country.'
                : undefined}
            />
            <div aria-live="polite" style={{ marginTop: 12, fontSize: 12, lineHeight: 1.5, color: alpha(TEXT, 0.78) }}>
              {availabilityLine(dist.countries, dist.countriesMode)}
            </div>
            <div style={{ marginTop: 6, fontSize: 11, lineHeight: 1.5, color: token.muted }}>
              Territory is recorded with the film. Playback is not geo-gated yet, so members everywhere can still watch it.
            </div>
          </div>
        )}
      </div>

      {dist.model !== 'premiere' && (
        <div style={{ marginTop: 28 }}>
          <label style={lbl}>Release</label>
          <div style={{ fontSize: 11, color: MUTED, marginBottom: 12, lineHeight: 1.5 }}>
            {w.mode === 'creator' && !w.isEdit
              ? 'Pick when the film goes live once it is approved. A submitted film stays invisible to the public until an admin releases it.'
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
              <DateTimeField
                label="Release date and time"
                value={dist.releaseAt}
                onChange={(next) => set({ releaseAt: next })}
                hint="The film stays invisible to the public until this moment, then appears automatically."
              />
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
