'use client';

/**
 * One editorial door on `/browse`.
 *
 * Its shape is decided by its `key` (`doorKind`) and, for two keys, by the
 * catalogue (`resolveDoorFilms`). So the card shows what the page will render
 * and nothing else: no Title field the page never reads, no Curated/Algorithm
 * toggle Discover does not have, no `section_type` machinery borrowed from Home.
 */

import { AlertTriangle, ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { FilmSearchInput, sectionInput } from '../adminEditors';
import { alpha, control, font, radius, token } from '@/lib/tokens';
import { Switch } from '@/components/ui/Selection';
import type { AdminFilmRow } from '@/lib/adminFilms';
import {
  hasRule,
  resolveDoorFilms,
  ruleLabel,
  type DoorKind,
  type DoorPool,
} from '@/lib/discoverRules';
import { isPubliclyVisible, toStripFilm, type DoorDraft } from './draft';
import PosterStrip from './PosterStrip';

const fieldLabel: React.CSSProperties = {
  display: 'block',
  marginBottom: 4,
  fontFamily: font.body,
  fontSize: 10,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: token.muted,
};

const smallButton = (disabled = false): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 28,
  height: 28,
  padding: 0,
  background: 'transparent',
  border: `1px solid ${alpha(token.muted, 0.3)}`,
  borderRadius: radius.md,
  color: disabled ? alpha(token.muted, 0.45) : token.muted,
  cursor: disabled ? 'default' : 'pointer',
});

const kindWord: Record<DoorKind, string> = {
  films: 'Films',
  collections: 'Collections',
  essays: 'Essays',
};

export default function DoorCard({
  door,
  index,
  total,
  kind,
  pool,
  filmsById,
  isGold,
  onPatch,
  onMove,
  onDelete,
  onAddFilm,
  onPickMyself,
  onResetToRule,
  collections,
  essays,
  error,
}: {
  door: DoorDraft;
  index: number;
  total: number;
  kind: DoorKind;
  pool: DoorPool<AdminFilmRow>;
  filmsById: Map<number, AdminFilmRow>;
  isGold: boolean;
  onPatch: (patch: Partial<DoorDraft>) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
  onAddFilm: (id: number) => void;
  onPickMyself: () => void;
  onResetToRule: () => void;
  collections: { id: number; name: string; filmCount: number }[];
  essays: { id: number; title: string }[];
  error?: string;
}) {
  const headingId = `door-${door.key}`;
  const ruleBacked = hasRule(door.key);
  const inRuleMode = ruleBacked && door.filmIds.length === 0;

  const curatedAll = door.filmIds
    .map(id => filmsById.get(id))
    .filter((f): f is AdminFilmRow => Boolean(f));
  const curatedVisible = curatedAll.filter(f => isPubliclyVisible(f));
  const hidden = curatedAll.filter(f => !isPubliclyVisible(f));

  const resolved = kind === 'films'
    ? resolveDoorFilms(door.key, curatedVisible, pool)
    : [];

  const count =
    kind === 'collections' ? `${collections.length} shown`
    : kind === 'essays' ? `${essays.length} shown`
    : `${resolved.length} ${resolved.length === 1 ? 'film' : 'films'}`;

  const mode =
    kind !== 'films' ? 'set by key'
    : inRuleMode ? 'chosen by rule'
    : 'chosen by you';

  return (
    <section
      aria-labelledby={headingId}
      className="ah-door-card"
      style={{
        background: token.surface,
        border: `1px solid ${alpha(token.text, 0.07)}`,
        borderLeft: isGold ? `2px solid ${token.gold}` : `1px solid ${alpha(token.text, 0.07)}`,
        borderRadius: radius.md,
        marginBottom: 12,
      }}
    >
      <style>{`
        .ah-door-card { padding: 14px; }
        .ah-door-copy { display: grid; grid-template-columns: 1fr; gap: 12px; margin-bottom: 14px; }
        @media (min-width: 768px) {
          .ah-door-card { padding: 18px; }
          .ah-door-copy { grid-template-columns: 1fr 1fr; }
        }
      `}</style>
      {/* Header: what the door is, and whether the page shows it. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <h4
          id={headingId}
          style={{
            margin: 0,
            flex: '1 1 180px',
            minWidth: 0,
            fontFamily: font.mono,
            fontSize: 10.5,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: token.text,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {door.label || 'Untitled door'}
        </h4>

        {isGold && (
          <span
            style={{
              fontFamily: font.mono,
              fontSize: 9,
              letterSpacing: '0.12em',
              padding: '2px 6px',
              borderRadius: radius.pill,
              border: `1px solid ${alpha(token.gold, 0.6)}`,
              color: token.gold,
            }}
          >
            Gold
          </span>
        )}

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontFamily: font.mono,
            fontSize: 10,
            letterSpacing: '0.08em',
            color: token.text,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: door.enabled ? token.apparatus : alpha(token.muted, 0.6),
            }}
          />
          {door.enabled ? 'LIVE' : 'HIDDEN'}
        </span>

        <Switch
          on={door.enabled}
          ariaLabel={`Show ${door.label || 'this door'} on Discover`}
          onChange={() => onPatch({ enabled: !door.enabled })}
        />

        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={`Move ${door.label || 'door'} up`}
            title="Move up"
            style={smallButton(index === 0)}
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            aria-label={`Move ${door.label || 'door'} down`}
            title="Move down"
            style={smallButton(index === total - 1)}
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${door.label || 'door'}`}
            title="Delete door"
            style={smallButton()}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Copy — the two strings the page actually prints. */}
      <div className="ah-door-copy">
        <div>
          <label htmlFor={`${door.key}-label`} style={fieldLabel}>
            Label on the page
          </label>
          <input
            id={`${door.key}-label`}
            value={door.label}
            onChange={e => onPatch({ label: e.target.value })}
            placeholder="e.g. New Arrivals"
            style={{ ...sectionInput, maxWidth: '100%' }}
          />
        </div>
        <div>
          <label htmlFor={`${door.key}-note`} style={fieldLabel}>
            Note
          </label>
          <input
            id={`${door.key}-note`}
            value={door.note}
            onChange={e => onPatch({ note: e.target.value })}
            placeholder="One line under the label"
            style={{ ...sectionInput, maxWidth: '100%' }}
          />
        </div>
      </div>

      {/* What the door contains. */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 10,
          fontFamily: font.mono,
          fontSize: 10,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: token.muted,
        }}
      >
        <span>{kindWord[kind]}</span>
        <span aria-hidden="true">·</span>
        <span>{count}</span>
        <span aria-hidden="true">·</span>
        <span>{mode}</span>
      </div>

      {kind === 'collections' && (
        <>
          {collections.length === 0 ? (
            <p style={{ margin: 0, fontFamily: font.body, fontSize: 12, color: token.muted, lineHeight: 1.5 }}>
              No collection has a published film in it yet, so this door does not render.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {collections.map(c => (
                <span
                  key={c.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 9px',
                    border: `1px solid ${alpha(token.muted, 0.3)}`,
                    borderRadius: radius.md,
                    fontFamily: font.body,
                    fontSize: 11,
                    color: token.text,
                  }}
                >
                  {c.name}
                  <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{c.filmCount}</span>
                </span>
              ))}
            </div>
          )}
          <Link
            href="/admin/collections"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 24,
              fontFamily: font.body,
              fontSize: 11,
              color: token.text,
              textDecoration: 'underline',
            }}
          >
            Edit these in Collections
          </Link>
        </>
      )}

      {kind === 'essays' && (
        <>
          {essays.length === 0 ? (
            <p style={{ margin: 0, fontFamily: font.body, fontSize: 12, color: token.muted, lineHeight: 1.5 }}>
              No published essay is tied to a film on the page yet, so this door does not render.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {essays.map(e => (
                <span
                  key={e.id}
                  style={{
                    padding: '4px 9px',
                    border: `1px solid ${alpha(token.muted, 0.3)}`,
                    borderRadius: radius.md,
                    fontFamily: font.body,
                    fontSize: 11,
                    color: token.text,
                  }}
                >
                  {e.title}
                </span>
              ))}
            </div>
          )}
          <Link
            href="/admin/first-draft"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 24,
              fontFamily: font.body,
              fontSize: 11,
              color: token.text,
              textDecoration: 'underline',
            }}
          >
            Edit these in The First Draft
          </Link>
        </>
      )}

      {kind === 'films' && (
        <>
          <PosterStrip
            films={resolved.map(toStripFilm)}
            doorLabel={door.label || 'this door'}
            emptyLabel={
              inRuleMode
                ? 'The rule matches nothing in the catalogue right now. The page drops this door.'
                : 'No films picked. The page drops this door.'
            }
            onRemove={inRuleMode ? undefined : id => onPatch({ filmIds: door.filmIds.filter(x => x !== id) })}
            onMove={
              inRuleMode
                ? undefined
                : (from, dir) => {
                    const next = [...door.filmIds];
                    const to = from + dir;
                    if (to < 0 || to >= next.length) return;
                    [next[from], next[to]] = [next[to], next[from]];
                    onPatch({ filmIds: next });
                  }
            }
          />

          {inRuleMode ? (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontFamily: font.body, fontSize: 12, lineHeight: 1.55, color: token.text, marginBottom: 8 }}>
                Rule: {ruleLabel(door.key)}.
              </div>
              <button
                type="button"
                onClick={onPickMyself}
                aria-label={`Pick the films in ${door.label || 'this door'} myself`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 28,
                  padding: '6px 12px',
                  background: 'transparent',
                  border: `1px solid ${alpha(token.muted, 0.4)}`,
                  borderRadius: radius.md,
                  color: token.text,
                  fontFamily: font.body,
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                Pick these myself
              </button>
            </div>
          ) : (
            <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px', minWidth: 200, maxWidth: 320 }}>
                <FilmSearchInput
                  films={[...filmsById.values()]}
                  value={null}
                  onChange={id => { if (id && !door.filmIds.includes(id)) onAddFilm(id); }}
                  placeholder="+ Add a film"
                  ariaLabel={`Add a film to ${door.label || 'this door'}`}
                />
              </div>
              {ruleBacked && (
                <button
                  type="button"
                  onClick={onResetToRule}
                  aria-label={`Reset ${door.label || 'this door'} to its rule`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 28,
                    padding: '6px 12px',
                    background: 'transparent',
                    border: `1px solid ${alpha(token.muted, 0.4)}`,
                    borderRadius: radius.md,
                    color: token.text,
                    fontFamily: font.body,
                    fontSize: 11,
                    cursor: 'pointer',
                  }}
                >
                  Reset to rule
                </button>
              )}
            </div>
          )}

          {hidden.length > 0 && (
            <div
              role="status"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                marginTop: 12,
                padding: '9px 11px',
                background: alpha(token.apparatus, 0.12),
                border: `1px solid ${alpha(token.apparatus, 0.45)}`,
                borderRadius: radius.md,
                fontFamily: font.body,
                fontSize: 11.5,
                lineHeight: 1.5,
                color: token.text,
              }}
            >
              <AlertTriangle size={13} color={token.apparatus} style={{ marginTop: 1, flex: '0 0 auto' }} aria-hidden="true" />
              <span>
                {hidden.length === 1 ? 'One picked film is' : `${hidden.length} picked films are`} not visible on the
                public page (draft, scheduled or unpublished), so {hidden.length === 1 ? 'it does' : 'they do'} not
                appear: {hidden.map(f => f.title).join(', ')}.
              </span>
            </div>
          )}
        </>
      )}

      {error && (
        <div
          role="alert"
          style={{
            marginTop: 10,
            padding: '9px 11px',
            background: alpha(control.danger, 0.12),
            border: `1px solid ${alpha(control.danger, 0.45)}`,
            borderRadius: radius.md,
            fontFamily: font.body,
            fontSize: 11.5,
            lineHeight: 1.5,
            color: token.text,
          }}
        >
          {error}
        </div>
      )}
    </section>
  );
}
