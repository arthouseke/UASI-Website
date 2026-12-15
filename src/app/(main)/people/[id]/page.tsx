import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { getPublicPerson, getPublicPersonCredits } from '@/lib/people-server';
import { toAbsolute } from '@/lib/site';
import PosterCard from '@/components/film/PosterCard';
import { alpha, font, radius, token } from '@/lib/tokens';

interface PageProps {
  params: Promise<{ id: string }>;
}

function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const person = await getPublicPerson(parseInt(id, 10));
  if (!person) return { title: 'Person not found' };
  const role = person.knownForDepartment ? `${person.knownForDepartment} · ` : '';
  return {
    title: person.name,
    description: person.bio?.slice(0, 160) || `${role}${person.name} on Arthouse.`,
    alternates: { canonical: `/people/${person.id}` },
    openGraph: {
      title: person.name,
      description: person.bio?.slice(0, 160) || `${person.name} on Arthouse.`,
      url: `/people/${person.id}`,
      images: person.photoUrl ? [{ url: toAbsolute(person.photoUrl), alt: person.name }] : undefined,
    },
  };
}

function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: 10,
        paddingBottom: 8,
        marginBottom: 16,
        borderBottom: `2px solid ${alpha(token.text, 0.16)}`,
      }}
    >
      <h2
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
      </h2>
      {count !== undefined && <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{count}</span>}
    </div>
  );
}

export default async function PersonPage({ params }: PageProps) {
  const { id } = await params;
  const personId = parseInt(id, 10);
  const person = await getPublicPerson(personId);
  if (!person) notFound();

  const credits = await getPublicPersonCredits(person.id);

  const departments = new Map<string, { role: string; films: typeof credits.known_for }[]>();
  for (const credit of credits.crew) {
    const list = departments.get(credit.department) || [];
    const existing = list.find((entry) => entry.role === credit.role_label);
    if (existing) existing.films.push(credit.film);
    else list.push({ role: credit.role_label, films: [credit.film] });
    departments.set(credit.department, list);
  }

  const facts = [
    person.knownForDepartment ? { label: 'Department', value: person.knownForDepartment } : null,
    person.birthday ? { label: 'Born', value: person.birthday } : null,
    person.placeOfBirth ? { label: 'Place of birth', value: person.placeOfBirth } : null,
    person.deathday ? { label: 'Died', value: person.deathday } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: person.name,
    description: person.bio || undefined,
    image: person.photoUrl ? toAbsolute(person.photoUrl) : undefined,
    jobTitle: person.knownForDepartment || undefined,
    birthDate: person.birthday || undefined,
    birthPlace: person.placeOfBirth || undefined,
    url: toAbsolute(`/people/${person.id}`),
    sameAs: [person.homepage, person.imdbId ? `https://www.imdb.com/name/${person.imdbId}/` : null].filter(Boolean),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

      <div style={{ background: token.bg, minHeight: '100vh' }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', padding: '40px 24px 96px' }}>
          <Link
            href="/browse"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              minHeight: 24,
              fontFamily: font.mono,
              fontSize: 10,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: token.muted,
              textDecoration: 'none',
            }}
          >
            ← Discover
          </Link>

          {/* Identity */}
          <header
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 220px) minmax(0, 1fr)',
              gap: 32,
              alignItems: 'start',
              marginTop: 24,
            }}
            className="ah-person-head"
          >
            <div
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '2 / 3',
                overflow: 'hidden',
                borderRadius: radius.md,
                background: alpha(token.text, 0.03),
                border: `1px solid ${alpha(token.text, 0.12)}`,
              }}
            >
              {person.photoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={person.photoUrl}
                  alt={person.name}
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
                    fontSize: 56,
                    color: alpha(token.muted, 0.7),
                  }}
                >
                  {person.name.charAt(0)}
                </div>
              )}
            </div>

            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  margin: '0 0 14px',
                  fontFamily: font.display,
                  fontWeight: 800,
                  fontSize: 44,
                  lineHeight: 0.98,
                  letterSpacing: '-0.03em',
                  color: token.text,
                }}
              >
                {person.name}
              </h1>

              {facts.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 28px', marginBottom: 22 }}>
                  {facts.map((fact) => (
                    <div key={fact.label}>
                      <div
                        style={{
                          fontFamily: font.mono,
                          fontSize: 9,
                          letterSpacing: '0.14em',
                          textTransform: 'uppercase',
                          color: token.muted,
                        }}
                      >
                        {fact.label}
                      </div>
                      <div style={{ marginTop: 3, fontSize: 13, color: token.text }}>{fact.value}</div>
                    </div>
                  ))}
                </div>
              )}

              {person.bio && (
                <p style={{ margin: '0 0 20px', maxWidth: 680, fontSize: 14, lineHeight: 1.75, color: alpha(token.text, 0.82) }}>
                  {person.bio}
                </p>
              )}

              {person.alsoKnownAs.length > 0 && (
                <p style={{ margin: '0 0 16px', fontSize: 12, lineHeight: 1.6, color: token.muted }}>
                  Also credited as {person.alsoKnownAs.join(' · ')}
                </p>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
                <span style={{ fontFamily: font.mono, fontSize: 11, color: token.muted }}>
                  {credits.stats.films} {credits.stats.films === 1 ? 'film' : 'films'} on Arthouse
                  {credits.stats.acting > 0 &&
                    ` · ${credits.stats.acting} acting ${credits.stats.acting === 1 ? 'credit' : 'credits'}`}
                  {credits.stats.crew > 0 &&
                    ` · ${credits.stats.crew} crew ${credits.stats.crew === 1 ? 'credit' : 'credits'}`}
                </span>
                {person.imdbId && (
                  <a
                    href={`https://www.imdb.com/name/${person.imdbId}/`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      minHeight: 24,
                      fontFamily: font.mono,
                      fontSize: 10,
                      letterSpacing: '0.1em',
                      textTransform: 'uppercase',
                      color: token.muted,
                      textDecoration: 'none',
                    }}
                  >
                    IMDb <ExternalLink size={11} aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </header>

          {credits.known_for.length > 0 && (
            <section style={{ marginTop: 52 }}>
              <SectionTitle title="Known for" />
              <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, scrollbarWidth: 'none' }}>
                {credits.known_for.map((film) => (
                  <PosterCard
                    key={film.id}
                    film={{ id: film.id, title: film.title, year: film.year ? String(film.year) : undefined, portrait: film.poster_url || undefined }}
                    href={`/film/${film.id}`}
                    width={150}
                  />
                ))}
              </div>
            </section>
          )}

          {credits.acting.length > 0 && (
            <section style={{ marginTop: 52 }}>
              <SectionTitle title="Acting" count={credits.acting.length} />
              <div style={{ borderTop: `1px solid ${alpha(token.text, 0.08)}` }}>
                {credits.acting.map((credit, i) => (
                  <div
                    key={`${credit.film.id}-${credit.character_name}-${i}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) auto',
                      gap: 16,
                      alignItems: 'baseline',
                      padding: '10px 0',
                      borderBottom: `1px solid ${alpha(token.text, 0.06)}`,
                    }}
                    className="ah-credit-row"
                  >
                    <Link
                      href={`/film/${credit.film.id}`}
                      style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, fontSize: 13.5, color: token.text, textDecoration: 'none' }}
                    >
                      {credit.film.title}
                    </Link>
                    <span style={{ fontFamily: font.mono, fontSize: 11, color: token.muted }}>
                      {credit.character_name || ''}
                    </span>
                    <span style={{ fontFamily: font.mono, fontSize: 11, color: token.muted }}>
                      {credit.film.year || ''}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {departments.size > 0 && (
            <section style={{ marginTop: 52 }}>
              <SectionTitle title="Crew" count={credits.crew.length} />
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                  gap: '28px 48px',
                  alignItems: 'start',
                }}
              >
                {[...departments.entries()].map(([department, roles]) => (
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
                    {roles.map((entry) => (
                      <div key={entry.role} style={{ padding: '9px 0', borderBottom: `1px solid ${alpha(token.text, 0.05)}` }}>
                        <div style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{entry.role}</div>
                        <div style={{ marginTop: 3, fontSize: 12.5, lineHeight: 1.5, color: token.text }}>
                          {entry.films.map((film, i) => (
                            <span key={`${film.id}-${i}`}>
                              {i > 0 && <span style={{ color: token.muted }}>, </span>}
                              <Link href={`/film/${film.id}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 24, color: token.text, textDecoration: 'none' }}>
                                {film.title}
                              </Link>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )}

          {credits.stats.films === 0 && (
            <p style={{ marginTop: 48, fontSize: 13, color: token.muted }}>
              This person has no published credits on Arthouse yet.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
