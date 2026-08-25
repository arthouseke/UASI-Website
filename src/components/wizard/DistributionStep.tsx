'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { FilmDraftApi, DistributionState } from './useFilmDraft';
import { card, cardTitle, cardHint, grid, inp, lbl, Field, ACCENT } from './wizardStyles';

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
        background: selected ? 'rgba(45,95,232,0.12)' : 'rgba(255,255,255,0.02)',
        border: `1px solid ${selected ? ACCENT : 'rgba(255,255,255,0.09)'}`,
        borderRadius: 2, color: '#EDE6D6', display: 'flex', flexDirection: 'column', gap: 8,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 14 }}>{children}</div>
    </button>
  );
}

export default function DistributionStep({ w }: { w: FilmDraftApi }) {
  const dist = w.distribution;
  const set = (patch: Partial<DistributionState>) => w.setDistributionPatch(patch);
  const [countryInput, setCountryInput] = useState('');

  const addCountry = (name: string) => {
    const clean = name.trim();
    if (clean && !dist.countries.includes(clean)) {
      set({ countries: [...dist.countries, clean] });
    }
    setCountryInput('');
  };

  const removeCountry = (name: string) => {
    set({ countries: dist.countries.filter(c => c !== name) });
  };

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
              {dist.model === m.key && <Check size={16} color="#2D5FE8" />}
            </div>
            <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', lineHeight: 1.5 }}>{m.desc}</div>
          </DistributionCard>
        ))}
      </div>

      {dist.model === 'premiere' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 16, padding: '16px', background: 'rgba(155,160,172,0.08)', border: `1px solid ${ACCENT}`, borderRadius: 2 }}>
          <Field label="Premiere window (rental) starts">
            <input type="datetime-local" value={dist.premiereDate} onChange={(e) => set({ premiereDate: e.target.value })} style={inp} />
          </Field>
          <Field label="Drops to streaming">
            <input type="datetime-local" value={dist.streamingDate} onChange={(e) => set({ streamingDate: e.target.value })} style={inp} />
            <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)', marginTop: 4 }}>Members get an exclusive rental window; then it joins the library at this time.</div>
          </Field>
        </div>
      )}

      <div style={{ marginTop: 28 }}>
        <label style={lbl}>Countries of distribution</label>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <input
            type="text"
            value={countryInput}
            onChange={(e) => setCountryInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCountry(countryInput); } }}
            placeholder="Type a country and press Enter"
            style={{ ...inp, flex: 1 }}
          />
          <button onClick={() => addCountry(countryInput)} style={{ padding: '10px 18px', background: ACCENT, border: 'none', color: '#EDE6D6', cursor: 'pointer', fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', borderRadius: 2 }}>Add</button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {COMMON_COUNTRIES.filter(c => !dist.countries.includes(c)).slice(0, 12).map(c => (
            <button key={c} onClick={() => addCommon(c)} style={{ padding: '4px 10px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.09)', color: 'rgba(237,230,214,0.55)', cursor: 'pointer', fontSize: 10, fontFamily: "'Hanken Grotesk', sans-serif", borderRadius: 999 }}>+ {c}</button>
          ))}
        </div>
        {dist.countries.length === 0 ? (
          <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.3)' }}>Worldwide, unless you list specific countries above.</div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {dist.countries.map(c => (
              <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', background: 'rgba(155,160,172,0.12)', border: `1px solid ${ACCENT}`, borderRadius: 999, fontSize: 10, letterSpacing: '0.05em', textTransform: 'uppercase', fontWeight: 700, color: '#EDE6D6' }}>
                {c} <button onClick={() => removeCountry(c)} style={{ background: 'none', border: 'none', color: 'rgba(224,85,85,0.9)', cursor: 'pointer', padding: 0, display: 'flex' }}><X size={10} /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      {dist.model !== 'premiere' && (
        <div style={{ marginTop: 28 }}>
          <label style={lbl}>Release</label>
          <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)', marginBottom: 12, lineHeight: 1.5 }}>
            {w.mode === 'creator' && !w.isEdit
              ? 'Pick when the film should go live once it is approved — a submitted film stays invisible to the public until an admin releases it.'
              : 'Decide when the film becomes publicly visible. Scheduled films stay hidden until their release time passes.'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <DistributionCard selected={dist.releaseMode === 'now'} onSelect={() => set({ releaseMode: 'now', releaseAt: '' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Publish now</span>
                {dist.releaseMode === 'now' && <Check size={16} color="#2D5FE8" />}
              </div>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)' }}>Live immediately.</div>
            </DistributionCard>
            <DistributionCard selected={dist.releaseMode === 'schedule'} onSelect={() => set({ releaseMode: 'schedule' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Schedule</span>
                {dist.releaseMode === 'schedule' && <Check size={16} color="#2D5FE8" />}
              </div>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)' }}>Goes live at a set time.</div>
            </DistributionCard>
            <DistributionCard selected={dist.releaseMode === 'unreleased'} onSelect={() => set({ releaseMode: 'unreleased', releaseAt: '' })}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Not yet</span>
                {dist.releaseMode === 'unreleased' && <Check size={16} color="#2D5FE8" />}
              </div>
              <div style={{ fontSize: 11, color: 'rgba(237,230,214,0.45)' }}>Approved but unpublished.</div>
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
                <div style={{ fontSize: 10, color: 'rgba(237,230,214,0.3)', marginTop: 4 }}>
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