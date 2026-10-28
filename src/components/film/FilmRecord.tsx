'use client';

import type { Film } from '@/lib/allFilms';
import type { DeliverySpecs } from '@/lib/delivery';
import { audioLayoutLabel, audioSummary } from '@/lib/delivery';
import { alpha, font, radius, token } from '@/lib/tokens';

/**
 * The film page's record.
 *
 * Same grammar as the upload wizard's Details panel — a poster/facts pane on
 * the left, then hairline label → value rows grouped into named sections — so
 * the page a member reads is the same record a creator filled in. Anything the
 * record does not know is omitted rather than printed as an em dash: an empty
 * row is a promise the page cannot keep.
 */

const WRITING_ROLES = new Set(['screenwriter', 'writer', 'original writer', 'story', 'novel']);

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 30 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '2px 10px',
          paddingBottom: 7,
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
        {hint && <span style={{ fontSize: 11, lineHeight: 1.4, color: token.muted }}>{hint}</span>}
      </div>
      <div>{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      className="ah-record-row"
      style={{
        display: 'grid',
        gridTemplateColumns: '180px minmax(0, 1fr)',
        gap: 20,
        alignItems: 'baseline',
        padding: '13px 0',
        borderBottom: `1px solid ${alpha(token.text, 0.07)}`,
      }}
    >
      <div
        style={{
          fontFamily: font.body,
          fontSize: 11,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: alpha(token.text, 0.7),
          fontWeight: 700,
        }}
      >
        {label}
      </div>
      <div style={{ minWidth: 0, fontSize: 13.5, lineHeight: 1.65, color: alpha(token.text, 0.88) }}>
        {children}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 12,
        padding: '7px 0',
        borderBottom: `1px solid ${alpha(token.text, 0.06)}`,
      }}
    >
      <span
        style={{
          fontFamily: font.mono,
          fontSize: 10,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: token.muted,
        }}
      >
        {label}
      </span>
      <span style={{ fontSize: 12, color: token.text, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function Tags({ values }: { values: string[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {values.map((value) => (
        <span
          key={value}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            padding: '4px 10px',
            background: alpha(token.text, 0.04),
            border: `1px solid ${alpha(token.muted, 0.3)}`,
            borderRadius: radius.pill,
            fontFamily: font.tag,
            fontSize: 12,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: token.text,
            fontWeight: 600,
          }}
        >
          {value}
        </span>
      ))}
    </div>
  );
}

function formatRuntime(film: Film): string | null {
  const seconds = film.runtimeSeconds;
  const minutes = film.runtime;
  if (seconds && seconds > 0 && seconds < 3600) {
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  }
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

function formatDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function languageList(film: Film): string[] {
  const raw = film.language;
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return list.map((l) => l.trim()).filter(Boolean);
}

export default function FilmRecord({
  film,
  delivery,
  collectionNames,
}: {
  film: Film;
  delivery: DeliverySpecs | null;
  collectionNames: string[];
}) {
  const runtime = formatRuntime(film);
  const languages = languageList(film);
  const writers = [
    ...new Set(
      [
        ...String(film.screenwriters || '')
          .split(',')
          .map((s) => s.trim()),
        ...(film.crew || [])
          .filter((c) => WRITING_ROLES.has(String(c.roleKey || c.role || '').toLowerCase()))
          .map((c) => c.person),
      ].filter(Boolean),
    ),
  ];
  const directors = [
    ...new Set([film.director, ...(film.crew || []).filter((c) => c.roleKey === 'Director').map((c) => c.person)].filter(Boolean)),
  ];
  const premiere = formatDate(film.premiereDate);
  const streaming = formatDate(film.streamingDate);
  const published = formatDate(film.publishedAt);
  const quality = delivery?.qualityLabel || film.resolution || null;
  const audio = audioSummary(delivery) || film.audio || null;
  const subtitleLangs = (delivery?.subtitles || []).map((s) => s.label || s.language).filter(Boolean);
  const layouts = [
    ...new Set((delivery?.audio || []).map((track) => audioLayoutLabel(track.channels)).filter(Boolean) as string[]),
  ];

  const hasStory = !!(film.synopsis || film.tagline || film.curatorNote || film.filmmakerNotes);
  const hasCredits = directors.length > 0 || writers.length > 0 || !!film.studio || !!film.movement;
  const hasRelease = !!(film.year || runtime || film.rating || film.originCountry || languages.length || film.originalTitle || premiere || streaming || published);
  const hasRecognition = !!(film.festivals?.length || film.awards);
  const hasClassification = !!(film.genres?.length || film.mood?.length || film.themes?.length);
  const hasDelivery = !!(quality || audio || subtitleLangs.length || delivery?.hdr || delivery?.frameRate || delivery?.aspectRatio || delivery?.videoCodecs.length || film.chapters?.length);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '300px minmax(0, 1fr)',
        gap: 36,
        alignItems: 'start',
      }}
      className="ah-record"
    >
      {/* Left: the poster and the facts a member scans first. */}
      <aside style={{ position: 'sticky', top: 120 }} className="ah-record-aside">
        <div
          style={{
            position: 'relative',
            aspectRatio: '2 / 3',
            width: '100%',
            background: alpha(token.text, 0.03),
            border: `1px solid ${alpha(token.text, 0.12)}`,
            borderRadius: radius.md,
            overflow: 'hidden',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={film.portrait || film.hero}
            alt={`${film.title} poster`}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>

        <div style={{ marginTop: 22 }}>
          <div
            style={{
              fontFamily: font.mono,
              fontSize: 10,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: token.muted,
              marginBottom: 4,
            }}
          >
            At a glance
          </div>
          {film.year && <Fact label="Year" value={film.year} />}
          {runtime && <Fact label="Runtime" value={runtime} />}
          {film.rating && <Fact label="Certification" value={film.rating} />}
          {quality && <Fact label="Quality" value={quality} />}
          {audio && <Fact label="Audio" value={audio} />}
          {film.originCountry && <Fact label="Country" value={film.originCountry} />}
          {languages.length > 0 && <Fact label="Language" value={languages.join(', ')} />}
          {film.type && <Fact label="Type" value={film.type} />}
        </div>

        {collectionNames.length > 0 && (
          <div style={{ marginTop: 22 }}>
            <div
              style={{
                fontFamily: font.mono,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: token.muted,
                marginBottom: 8,
              }}
            >
              Featured in
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {collectionNames.map((name) => (
                <span
                  key={name}
                  style={{
                    padding: '5px 10px',
                    background: alpha(token.text, 0.04),
                    border: `1px solid ${alpha(token.muted, 0.3)}`,
                    borderRadius: radius.md,
                    fontFamily: font.tag,
                    fontSize: 12,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: token.text,
                    fontWeight: 600,
                  }}
                >
                  {name}
                </span>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Right: the record itself. Empty sections are not rendered. */}
      <div style={{ minWidth: 0 }}>
        {hasStory && (
          <Section title="Story">
            {film.synopsis && <Row label="Overview">{film.synopsis}</Row>}
            {film.tagline && (
              <Row label="Tagline">
                <span style={{ fontStyle: 'italic' }}>&ldquo;{film.tagline}&rdquo;</span>
              </Row>
            )}
            {film.curatorNote && <Row label="Curator's note">{film.curatorNote}</Row>}
            {film.filmmakerNotes && <Row label="Filmmaker's note">{film.filmmakerNotes}</Row>}
          </Section>
        )}

        {hasCredits && (
          <Section title="Credits">
            {directors.length > 0 && <Row label="Director">{directors.join(', ')}</Row>}
            {writers.length > 0 && <Row label="Writing">{writers.join(', ')}</Row>}
            {film.studio && <Row label="Studio">{film.studio}</Row>}
            {film.movement && <Row label="Movement">{film.movement}</Row>}
          </Section>
        )}

        {hasRelease && (
          <Section title="Release">
            {film.originalTitle && <Row label="Original title">{film.originalTitle}</Row>}
            {film.year && <Row label="Year">{film.year}</Row>}
            {runtime && <Row label="Runtime">{runtime}</Row>}
            {film.rating && (
              <Row label="Certification">
                {film.rating}
                <span style={{ marginLeft: 8, fontSize: 11, color: token.muted }}>
                  set by the distributor, not scored by members
                </span>
              </Row>
            )}
            {film.originCountry && <Row label="Country">{film.originCountry}</Row>}
            {languages.length > 0 && <Row label="Language">{languages.join(', ')}</Row>}
            {premiere && <Row label="Premiered">{premiere}</Row>}
            {streaming && <Row label="Streaming from">{streaming}</Row>}
            {published && <Row label="Added to Arthouse">{published}</Row>}
          </Section>
        )}

        {hasRecognition && (
          <Section title="Recognition">
            {film.festivals && film.festivals.length > 0 && <Row label="Festivals">{film.festivals.join(', ')}</Row>}
            {film.awards && <Row label="Awards">{film.awards}</Row>}
          </Section>
        )}

        {hasClassification && (
          <Section title="Classification" hint="How this film is filed in the library">
            {film.genres?.length > 0 && (
              <Row label="Genres">
                <Tags values={film.genres} />
              </Row>
            )}
            {film.mood && film.mood.length > 0 && (
              <Row label="Moods">
                <Tags values={film.mood} />
              </Row>
            )}
            {film.themes && film.themes.length > 0 && (
              <Row label="Themes">
                <Tags values={film.themes} />
              </Row>
            )}
            {(film.arthouse || film.isDebut) && (
              <Row label="Marks">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {film.arthouse && <Tags values={['Arthouse Original']} />}
                  {film.isDebut && <Tags values={['Debut feature']} />}
                </div>
              </Row>
            )}
          </Section>
        )}

        {hasDelivery && (
          <Section
            title="Delivery"
            hint={delivery ? "Measured from this film's own stream" : "From the film's catalogue record"}
          >
            {quality && <Row label="Best quality">{quality}</Row>}
            {delivery && delivery.qualities.length > 0 && (
              <Row label="Renditions">{delivery.qualities.map((h) => (h >= 2160 ? '2160p' : `${h}p`)).join(' · ')}</Row>
            )}
            {delivery && delivery.videoCodecs.length > 0 && <Row label="Video">{delivery.videoCodecs.join(' · ')}</Row>}
            {delivery?.frameRate ? <Row label="Frame rate">{`${delivery.frameRate.toFixed(2).replace(/\.00$/, '')} fps`}</Row> : null}
            {delivery?.aspectRatio && <Row label="Aspect ratio">{delivery.aspectRatio}</Row>}
            {delivery?.hdr && <Row label="Colour">{delivery.hdr === 'SDR' ? 'SDR' : `${delivery.hdr} HDR`}</Row>}
            {audio && (
              <Row label="Audio">{layouts.length > 1 ? `${audio} (${layouts.join(' · ')})` : audio}</Row>
            )}
            {subtitleLangs.length > 0 && <Row label="Subtitles">{subtitleLangs.join(', ')}</Row>}
            {film.chapters && film.chapters.length > 0 && <Row label="Chapters">{`${film.chapters.length} chapters`}</Row>}
          </Section>
        )}
      </div>
    </div>
  );
}
