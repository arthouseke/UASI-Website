'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Film } from '@/lib/allFilms';
import { crewRoleDepartment, crewRoleLabel, crewRoleOrder } from '@/lib/crewRoles';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * Cast & Crew — hierarchy, not a poster wall.
 *
 * The old tab was two horizontal strips of 2:3 thumbnails with `cursor:
 * pointer` and no handler; half the credit lines were 9px at ~2.4:1. A member
 * could not tell who directed the film. This reads in billing order:
 *
 *   header (director + writers) → top-billed cast → full cast → crew by department
 *
 * Every name links to its person page when the credit is linked to the People
 * library; an unlinked credit stays plain text rather than a dead link.
 */

const TOP_BILLED = 8;

function Headline({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '120px minmax(0, 1fr)',
        gap: 16,
        alignItems: 'baseline',
        padding: '11px 0',
        borderBottom: `1px solid ${alpha(token.text, 0.08)}`,
      }}
      className="ah-credit-headline"
    >
      <span
        style={{
          fontFamily: font.mono,
          fontSize: 10,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: token.muted,
        }}
      >
        {label}
      </span>
      <span style={{ fontSize: 15, lineHeight: 1.5, color: token.text }}>{children}</span>
    </div>
  );
}

function PersonLink({ name, personId }: { name: string; personId?: number }) {
  if (!personId) return <span>{name}</span>;
  // The name stays Newsprint in every state — Blue as text at 12.5px is 3.8:1
  // on Void, so the apparatus voice shows up in the rule beneath it instead.
  return (
    <Link
      href={`/people/${personId}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 24,
        color: token.text,
        textDecoration: 'none',
        borderBottom: `1px solid ${alpha(token.muted, 0.4)}`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderBottomColor = token.apparatus;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderBottomColor = alpha(token.muted, 0.4);
      }}
      onFocus={(e) => {
        e.currentTarget.style.borderBottomColor = token.apparatus;
      }}
      onBlur={(e) => {
        e.currentTarget.style.borderBottomColor = alpha(token.muted, 0.4);
      }}
    >
      {name}
    </Link>
  );
}

function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: 10,
        paddingBottom: 8,
        marginBottom: 4,
        borderBottom: `2px solid ${alpha(token.text, 0.16)}`,
      }}
    >
      <h3
        style={{
          margin: 0,
          fontFamily: font.mono,
          fontSize: 11,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: token.text,
          fontWeight: 600,
        }}
      >
        {title}
      </h3>
      {count !== undefined && (
        <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{count}</span>
      )}
    </div>
  );
}

/**
 * A person's portrait at list scale.
 *
 * The cast cards are 2:3 poster frames; a crew list of 20 names cannot carry
 * poster frames, so the same idea is compressed instead: a 30px tile in the
 * system radius, initials in the display face when the People library has no
 * portrait yet (which is the common case — an older film's camera operator
 * rarely has one). The roster is honest either way, and it reads at the same
 * rhythm as the cast row above it.
 */
function Portrait({ name, photoUrl }: { name: string; photoUrl?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: 30,
        height: 30,
        flexShrink: 0,
        overflow: 'hidden',
        borderRadius: radius.md,
        background: alpha(token.text, 0.04),
        border: `1px solid ${alpha(token.text, 0.1)}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {photoUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={photoUrl}
          alt=""
          loading="lazy"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <span
          style={{
            fontFamily: font.display,
            fontWeight: 700,
            fontSize: 12,
            color: alpha(token.muted, 0.85),
          }}
        >
          {name.charAt(0)}
        </span>
      )}
    </span>
  );
}

export default function CastCrew({ film }: { film: Film }) {
  const [showAllCast, setShowAllCast] = useState(false);

  const directors = useMemo(() => {
    const linked = (film.crew || []).filter((c) => (c.roleKey || c.role) === 'Director');
    const seen = new Set(linked.map((c) => c.person));
    const list = linked.map((c) => ({ name: c.person, personId: c.personId }));
    for (const name of String(film.director || '').split(',').map((s) => s.trim())) {
      if (name && !seen.has(name)) list.push({ name, personId: undefined });
    }
    return list;
  }, [film.crew, film.director]);

  const writers = useMemo(() => {
    const roles = new Set(['Screenwriter', 'Writer', 'Original Writer', 'Story']);
    const out: { name: string; personId?: number }[] = [];
    const seen = new Set<string>();
    for (const member of film.crew || []) {
      if (!roles.has(String(member.roleKey || ''))) continue;
      if (seen.has(member.person)) continue;
      seen.add(member.person);
      out.push({ name: member.person, personId: member.personId });
    }
    for (const name of String(film.screenwriters || '').split(',').map((s) => s.trim())) {
      if (name && !seen.has(name)) {
        seen.add(name);
        out.push({ name, personId: undefined });
      }
    }
    return out;
  }, [film.crew, film.screenwriters]);

  const cast = film.cast || [];
  const topBilled = cast.slice(0, TOP_BILLED);
  const restCast = cast.slice(TOP_BILLED);

  const departments = useMemo(() => {
    const map = new Map<string, { person: string; role: string; personId?: number; photoUrl?: string; order: number }[]>();
    for (const member of film.crew || []) {
      const key = member.roleKey || member.role;
      // The header already carries directing + writing — repeating them here
      // turns a credit list into a puzzle.
      if (key === 'Director' || ['Screenwriter', 'Writer', 'Original Writer', 'Story'].includes(key)) continue;
      const department = member.department || crewRoleDepartment(key);
      const list = map.get(department) || [];
      list.push({
        person: member.person,
        role: crewRoleLabel(key),
        personId: member.personId,
        photoUrl: member.photoUrl,
        order: crewRoleOrder(key),
      });
      map.set(department, list);
    }
    return [...map.entries()]
      .map(([department, credits]) => ({
        department,
        credits: credits.sort((a, b) => a.order - b.order || a.person.localeCompare(b.person)),
      }))
      .sort((a, b) => a.department.localeCompare(b.department));
  }, [film.crew]);

  const hasCrew = directors.length > 0 || writers.length > 0 || departments.length > 0;
  // The two headline credits live above the crew grid, so the count must be the
  // number of rows actually listed — not the raw roster size.
  const crewCreditCount = departments.reduce((total, group) => total + group.credits.length, 0);
  if (cast.length === 0 && !hasCrew) {
    return (
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: token.muted }}>
        No credits have been filed for this film yet.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
      {/* Who made it — the question a film page has to answer first. */}
      {(directors.length > 0 || writers.length > 0 || film.studio) && (
        <section>
          <SectionTitle title="The film" />
          {directors.length > 0 && (
            <Headline label="Director">
              {directors.map((d, i) => (
                <span key={`${d.name}-${i}`}>
                  {i > 0 && <span style={{ color: token.muted }}>, </span>}
                  <PersonLink name={d.name} personId={d.personId} />
                </span>
              ))}
            </Headline>
          )}
          {writers.length > 0 && (
            <Headline label="Writing">
              {writers.map((w, i) => (
                <span key={`${w.name}-${i}`}>
                  {i > 0 && <span style={{ color: token.muted }}>, </span>}
                  <PersonLink name={w.name} personId={w.personId} />
                </span>
              ))}
            </Headline>
          )}
          {film.studio && <Headline label="Studio">{film.studio}</Headline>}
        </section>
      )}

      {topBilled.length > 0 && (
        <section>
          <SectionTitle title="Cast" count={cast.length} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))',
              gap: 18,
              marginTop: 14,
            }}
          >
            {topBilled.map((member) => (
              <div key={`${member.person}-${member.character || ''}`}>
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    aspectRatio: '2 / 3',
                    overflow: 'hidden',
                    borderRadius: radius.md,
                    background: alpha(token.text, 0.04),
                    border: `1px solid ${alpha(token.text, 0.1)}`,
                  }}
                >
                  {member.photoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={member.photoUrl}
                      alt=""
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: font.display,
                        fontWeight: 700,
                        fontSize: 30,
                        color: alpha(token.muted, 0.8),
                      }}
                    >
                      {member.person.charAt(0)}
                    </div>
                  )}
                </div>
                <div style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.35 }}>
                  <PersonLink name={member.person} personId={member.personId} />
                </div>
                {member.character && (
                  <div style={{ marginTop: 2, fontFamily: font.mono, fontSize: 10, color: token.muted }}>
                    {member.character}
                  </div>
                )}
              </div>
            ))}
          </div>

          {restCast.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowAllCast((v) => !v)}
                aria-expanded={showAllCast}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  marginTop: 18,
                  minHeight: 24,
                  padding: '6px 0',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  fontFamily: font.body,
                  fontSize: 11,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  fontWeight: 600,
                  color: token.muted,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.color = token.text;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.color = token.muted;
                }}
                onFocus={(e) => {
                  e.currentTarget.style.color = token.text;
                }}
                onBlur={(e) => {
                  e.currentTarget.style.color = token.muted;
                }}
              >
                {showAllCast ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                {showAllCast ? 'Hide the rest of the cast' : `All ${cast.length} cast members`}
              </button>

              {showAllCast && (
                <div style={{ marginTop: 14, borderTop: `1px solid ${alpha(token.text, 0.08)}` }}>
                  {restCast.map((member) => (
                    <div
                      key={`${member.person}-${member.character || ''}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 16,
                        alignItems: 'baseline',
                        padding: '9px 0',
                        borderBottom: `1px solid ${alpha(token.text, 0.06)}`,
                        fontSize: 13,
                      }}
                    >
                      <PersonLink name={member.person} personId={member.personId} />
                      <span style={{ fontFamily: font.mono, fontSize: 11, color: token.muted, textAlign: 'right' }}>
                        {member.character || ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {departments.length > 0 && (
        <section>
          <SectionTitle title="Crew" count={crewCreditCount} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '28px 40px',
              marginTop: 18,
              alignItems: 'start',
            }}
          >
            {departments.map(({ department, credits }) => (
              <div key={department}>
                <div
                  style={{
                    fontFamily: font.mono,
                    fontSize: 10,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: token.muted,
                    paddingBottom: 6,
                    borderBottom: `1px solid ${alpha(token.text, 0.12)}`,
                  }}
                >
                  {department}
                </div>
                {credits.map((credit, i) => (
                  <div
                    key={`${department}-${credit.person}-${credit.role}-${i}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '9px 0',
                      borderBottom: `1px solid ${alpha(token.text, 0.05)}`,
                      fontSize: 12.5,
                    }}
                  >
                    <Portrait name={credit.person} photoUrl={credit.photoUrl} />
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 14,
                        alignItems: 'baseline',
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <PersonLink name={credit.person} personId={credit.personId} />
                      <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted, textAlign: 'right' }}>
                        {credit.role}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
