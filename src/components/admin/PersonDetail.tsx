'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ExternalLink, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { TextField, Textarea } from '@/components/ui/Field';
import { Select } from '@/components/ui/Controls';
import { TagInput } from '@/components/ui/TagInput';
import { ConfirmModal } from '@/components/ui/Modal';
import { StatusPill, type PhaseGlyph } from '@/components/ui/StatusPill';
import { PersonPortrait } from '@/components/admin/PersonPortrait';
import type { PersonCredits, CreditFilm } from '@/lib/peopleCredits';
import { clearCache } from '@/lib/films';
import { alpha, control, font, radius, token } from '@/lib/tokens';

interface PersonForm {
  name: string;
  known_for_department: string;
  bio: string;
  birthday: string;
  deathday: string;
  place_of_birth: string;
  also_known_as: string[];
  homepage: string;
  tmdb_id: string;
  imdb_id: string;
  photo_url: string;
}

interface SpotlightUse {
  id: number;
  title: string;
  placement: string;
  enabled: boolean;
  role_override: string | null;
  film_override_count: number;
}

interface PersonApiResponse {
  person: Record<string, unknown>;
  credits: PersonCredits;
  spotlight: SpotlightUse[];
  defaults: { role: string; location: string; film_ids: number[] };
}

const EMPTY: PersonForm = {
  name: '',
  known_for_department: '',
  bio: '',
  birthday: '',
  deathday: '',
  place_of_birth: '',
  also_known_as: [],
  homepage: '',
  tmdb_id: '',
  imdb_id: '',
  photo_url: '',
};

const DEPARTMENT_OPTIONS = [
  { value: '', label: 'Not set' },
  { value: 'Acting', label: 'Acting' },
  { value: 'Directing', label: 'Directing' },
  { value: 'Writing', label: 'Writing' },
  { value: 'Production', label: 'Production' },
  { value: 'Camera', label: 'Camera' },
  { value: 'Editing', label: 'Editing' },
  { value: 'Art', label: 'Art' },
  { value: 'Sound', label: 'Sound' },
  { value: 'Costume & Make-Up', label: 'Costume & Make-Up' },
  { value: 'Visual Effects', label: 'Visual Effects' },
  { value: 'Crew', label: 'Crew' },
];

const supabasePromise = import('@/lib/supabase/client').then((m) => m.createClient());

function formFromPerson(person: Record<string, unknown>): PersonForm {
  return {
    name: String(person.name || ''),
    known_for_department: String(person.known_for_department || ''),
    bio: String(person.bio || ''),
    birthday: String(person.birthday || ''),
    deathday: String(person.deathday || ''),
    place_of_birth: String(person.place_of_birth || ''),
    also_known_as: Array.isArray(person.also_known_as) ? person.also_known_as.map(String) : [],
    homepage: String(person.homepage || ''),
    tmdb_id: person.tmdb_id == null ? '' : String(person.tmdb_id),
    imdb_id: String(person.imdb_id || ''),
    photo_url: String(person.photo_url || ''),
  };
}

function creditPhase(status: string): PhaseGlyph {
  if (status === 'published') return 'live';
  if (status === 'submitted') return 'review';
  if (status === 'approved') return 'processing';
  return 'draft';
}

export function PersonDetail({ personId }: { personId: string }) {
  const router = useRouter();
  const isNew = personId === 'new';
  const numericId = Number(personId);
  const validId = isNew || (Number.isInteger(numericId) && numericId > 0);

  const [form, setForm] = useState<PersonForm>(EMPTY);
  const [credits, setCredits] = useState<PersonCredits | null>(null);
  const [spotlight, setSpotlight] = useState<SpotlightUse[]>([]);
  const [defaults, setDefaults] = useState<PersonApiResponse['defaults'] | null>(null);
  const [createdAt, setCreatedAt] = useState('');
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [showAllActing, setShowAllActing] = useState(false);
  const [showAllCrew, setShowAllCrew] = useState(false);

  const returnTo = useMemo(() => {
    if (typeof window === 'undefined') return '/admin/people';
    const candidate = new URLSearchParams(window.location.search).get('returnTo') || '';
    return candidate.startsWith('/admin/people') && !candidate.startsWith('//') ? candidate : '/admin/people';
  }, []);

  useEffect(() => {
    if (isNew || !validId) return;
    let cancelled = false;
    fetch(`/api/admin/people/${numericId}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not load this person.');
        return body as PersonApiResponse;
      })
      .then((body) => {
        if (cancelled) return;
        setForm(formFromPerson(body.person));
        setCredits(body.credits);
        setSpotlight(body.spotlight || []);
        setDefaults(body.defaults);
        setCreatedAt(String(body.person.created_at || ''));
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Could not load this person.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [isNew, numericId, validId]);

  const set = <K extends keyof PersonForm>(key: K) => (value: PersonForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const save = async () => {
    setFormError('');
    const name = form.name.trim();
    if (!name) { setFormError('Name is required.'); return; }
    const tmdb = form.tmdb_id.trim();
    if (tmdb && (!/^\d+$/.test(tmdb) || Number(tmdb) <= 0)) {
      setFormError('TMDB ID must be a positive whole number.');
      return;
    }
    const payload = {
      name,
      known_for_department: form.known_for_department || null,
      bio: form.bio.trim(),
      birthday: form.birthday.trim() || null,
      deathday: form.deathday.trim() || null,
      place_of_birth: form.place_of_birth.trim() || null,
      also_known_as: form.also_known_as.map((alias) => alias.trim()).filter(Boolean),
      homepage: form.homepage.trim() || null,
      tmdb_id: tmdb ? Number(tmdb) : null,
      imdb_id: form.imdb_id.trim() || null,
      photo_url: form.photo_url.trim() || null,
    };

    setSaving(true);
    try {
      const supabase = await supabasePromise;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const people = supabase.from('people') as any;
      if (isNew) {
        const { data, error } = await people.insert(payload).select('id').single();
        if (error) throw new Error(error.message);
        clearCache();
        setSaved(true);
        router.replace(`/admin/people/${data.id}?returnTo=${encodeURIComponent(returnTo)}`);
      } else {
        const { error } = await people.update(payload).eq('id', numericId);
        if (error) throw new Error(error.message);
        clearCache();
        setSaved(true);
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save this person.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleteError('');
    setDeleting(true);
    try {
      const supabase = await supabasePromise;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from('people') as any).delete().eq('id', numericId);
      if (error) throw new Error(error.message);
      clearCache();
      router.push(returnTo);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete this person.');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (!validId) {
    return (
      <div role="alert" style={{ padding: 24, border: `1px solid ${control.dangerBorder}`, color: control.danger, borderRadius: radius.md, fontSize: 13 }}>
        Invalid person id. <Link href="/admin/people" style={{ color: control.danger }}>Back to People</Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading person" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ height: 30, width: 220, background: token.surface, borderRadius: radius.md }} />
        <div style={{ height: 360, background: token.surface, borderRadius: radius.md, opacity: 0.75 }} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Link href={returnTo} style={backLink}><ArrowLeft size={13} /> Back to People</Link>
        <div role="alert" style={{ padding: 18, border: `1px solid ${alpha(control.danger, 0.5)}`, color: control.danger, borderRadius: radius.md, fontSize: 13 }}>
          {loadError}
        </div>
      </div>
    );
  }

  const acting = credits?.acting || [];
  const crew = credits?.crew || [];
  const shownActing = showAllActing ? acting : acting.slice(0, 12);
  const shownCrew = showAllCrew ? crew : crew.slice(0, 16);
  const deleteWarning = (credits?.stats.credits || 0) > 0 || spotlight.length > 0
    ? `This person is attached to ${credits?.stats.credits || 0} credit${(credits?.stats.credits || 0) === 1 ? '' : 's'} and ${spotlight.length} Spotlight row${spotlight.length === 1 ? '' : 's'}. Deleting removes them from all films and Spotlight rows. This cannot be undone.`
    : 'Delete this person? This cannot be undone.';

  return (
    <div>
      <Link href={returnTo} style={backLink}><ArrowLeft size={13} /> Back to People</Link>
      <PageHeader
        eyebrow="Content · People"
        title={isNew ? 'New person' : form.name || 'Untitled person'}
        sub={isNew ? 'One profile, reused across every cast, crew and Spotlight credit.' : 'Edit the profile, review credits, and see where this person powers the Spotlight.'}
        actions={<Button onClick={() => { void save(); }} loading={saving}>{isNew ? 'Create person' : 'Save changes'}</Button>}
      />

      {formError && (
        <div role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: alpha(control.danger, 0.1), border: `1px solid ${alpha(control.danger, 0.45)}`, color: control.danger, borderRadius: radius.md, fontSize: 12 }}>
          {formError}
        </div>
      )}
      {saved && !isNew && !formError && (
        <div role="status" style={{ marginBottom: 16, fontSize: 11, color: token.muted, fontFamily: font.mono }}>Saved.</div>
      )}

      <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ width: 260, flex: '0 0 260px', maxWidth: '100%' }}>
          <PersonPortrait
            value={form.photo_url}
            onChange={(url) => set('photo_url')(url)}
            folder={`people/${isNew ? 'new' : numericId}`}
          />
          <div style={{ marginTop: 10 }}>
            <TextField label="Portrait URL" value={form.photo_url} onChange={set('photo_url')} placeholder="https://..." hint="Optional fallback when no upload is available." />
          </div>
        </div>

        <div style={{ flex: '1 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section style={panel}>
            <SectionLabel>Identity</SectionLabel>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <TextField label="Name" required value={form.name} onChange={set('name')} placeholder="Full name" />
              </div>
              <Select label="Known for" value={form.known_for_department} onChange={set('known_for_department')} options={DEPARTMENT_OPTIONS} />
              <TextField label="Birthday" value={form.birthday} onChange={set('birthday')} placeholder="1970-05-12 or 1970" />
              <TextField label="Deathday" value={form.deathday} onChange={set('deathday')} placeholder="Optional" />
              <TextField label="Place of birth" value={form.place_of_birth} onChange={set('place_of_birth')} placeholder="City, Country" />
            </div>
            <div style={{ marginTop: 14 }}>
              <Textarea label="Biography" value={form.bio} onChange={set('bio')} rows={5} placeholder="A short, factual biography." />
            </div>
            <div style={{ marginTop: 14 }}>
              <TagInput label="Also known as" value={form.also_known_as} onChange={set('also_known_as')} placeholder="Add an alias and press Enter" uppercase={false} hint="Aliases are matched when searching for this person." />
            </div>
          </section>

          <section style={panel}>
            <SectionLabel>References</SectionLabel>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
              <TextField label="TMDB ID" value={form.tmdb_id} onChange={set('tmdb_id')} inputMode="numeric" placeholder="e.g. 525" />
              <TextField label="IMDb ID" value={form.imdb_id} onChange={set('imdb_id')} placeholder="nm0000123" />
            </div>
            <div style={{ marginTop: 14 }}>
              <TextField label="Homepage" type="url" value={form.homepage} onChange={set('homepage')} placeholder="https://..." />
            </div>
            {form.homepage.trim() && (
              <a href={form.homepage} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 8, minHeight: 24, color: token.muted, fontSize: 11, fontFamily: font.body }}>
                <ExternalLink size={11} /> Open homepage
              </a>
            )}
          </section>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Button onClick={() => { void save(); }} loading={saving}>{isNew ? 'Create person' : 'Save changes'}</Button>
            <Link href={returnTo} style={{ ...backLink, margin: 0 }}>Cancel</Link>
          </div>
        </div>

        {!isNew && (
          <aside style={{ width: 280, flex: '0 0 280px', maxWidth: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section style={panel}>
              <SectionLabel>Profile</SectionLabel>
              <MetaRow label="ID" value={String(numericId)} />
              <MetaRow label="Created" value={createdAt ? new Date(createdAt).toLocaleDateString() : '—'} />
              <MetaRow label="Credits" value={`${credits?.stats.credits || 0}`} />
              <MetaRow label="Films" value={`${credits?.stats.films || 0}`} />
              <MetaRow label="Acting" value={`${credits?.stats.acting || 0}`} />
              <MetaRow label="Crew" value={`${credits?.stats.crew || 0}`} />
            </section>

            <section style={panel}>
              <SectionLabel>Spotlight defaults</SectionLabel>
              <p style={{ margin: '0 0 10px', fontSize: 12, lineHeight: 1.55, color: token.muted }}>
                Used when the Spotlight row leaves these fields blank. Manual overrides always win.
              </p>
              <MetaRow label="Role" value={defaults?.role || '—'} />
              <MetaRow label="Location" value={defaults?.location || '—'} />
              <MetaRow label="Films" value={defaults?.film_ids.length ? `${defaults.film_ids.length} suggested` : 'None yet'} />
            </section>

            <section style={panel}>
              <SectionLabel>Spotlight usage</SectionLabel>
              {spotlight.length === 0 ? (
                <p style={{ margin: 0, fontSize: 12, color: token.muted }}>Not used in a Spotlight row.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {spotlight.map((row) => (
                    <Link key={row.id} href={row.placement === 'discover' ? '/admin/discover' : '/admin/homepage'} style={{ textDecoration: 'none', display: 'block' }}>
                      <span style={{ display: 'block', fontSize: 12, color: token.text, fontFamily: font.body }}>{row.title}</span>
                      <span style={{ display: 'block', marginTop: 2, fontSize: 10, color: token.muted, fontFamily: font.mono }}>
                        {row.placement.toUpperCase()} · {row.enabled ? 'VISIBLE' : 'HIDDEN'}{row.role_override ? ' · ROLE OVERRIDE' : ''}{row.film_override_count ? ` · ${row.film_override_count} FILM OVERRIDE${row.film_override_count === 1 ? '' : 'S'}` : ''}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section style={{ ...panel, borderColor: alpha(control.danger, 0.25) }}>
              <SectionLabel>Danger zone</SectionLabel>
              <p style={{ margin: '0 0 10px', fontSize: 11, lineHeight: 1.5, color: token.muted }}>Deleting a person removes every credit and Spotlight reference.</p>
              <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}><Trash2 size={12} /> Delete person</Button>
              {deleteError && <div role="alert" style={{ marginTop: 8, fontSize: 11, color: control.danger }}>{deleteError}</div>}
            </section>
          </aside>
        )}
      </div>

      {!isNew && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 28 }}>
          <section style={panel}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
              <SectionLabel>Acting credits</SectionLabel>
              <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{acting.length}</span>
            </div>
            {acting.length === 0 ? <Empty>No acting credits.</Empty> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {shownActing.map((credit) => (
                  <CreditRow key={`${credit.film.id}-${credit.character_name}`} film={credit.film} detail={credit.character_name ? `as ${credit.character_name}` : 'Cast'} />
                ))}
                {acting.length > 12 && (
                  <button type="button" onClick={() => setShowAllActing((v) => !v)} style={showMore}>{showAllActing ? 'Show fewer' : `Show all ${acting.length}`}</button>
                )}
              </div>
            )}
          </section>

          <section style={panel}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
              <SectionLabel>Crew credits</SectionLabel>
              <span style={{ fontFamily: font.mono, fontSize: 10, color: token.muted }}>{crew.length}</span>
            </div>
            {crew.length === 0 ? <Empty>No crew credits.</Empty> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {shownCrew.map((credit) => (
                  <CreditRow key={`${credit.film.id}-${credit.role}`} film={credit.film} detail={`${credit.role_label} · ${credit.department}`} />
                ))}
                {crew.length > 16 && (
                  <button type="button" onClick={() => setShowAllCrew((v) => !v)} style={showMore}>{showAllCrew ? 'Show fewer' : `Show all ${crew.length}`}</button>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      <ConfirmModal
        open={confirmDelete}
        title="Delete person?"
        message={deleteWarning}
        confirmLabel="Delete person"
        onConfirm={() => { void remove(); }}
        onCancel={() => setConfirmDelete(false)}
        busy={deleting}
      />
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div style={{ fontFamily: font.mono, fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: token.muted, marginBottom: 12 }}>{children}</div>;
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '5px 0' }}>
      <span style={{ fontSize: 10, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.muted, fontFamily: font.body }}>{label}</span>
      <span style={{ fontSize: 11, color: token.text, fontFamily: font.mono, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function CreditRow({ film, detail }: { film: CreditFilm; detail: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr) auto', alignItems: 'center', gap: 10, minHeight: 46 }}>
      {film.poster_url ? (
        <img src={film.poster_url} alt="" style={{ width: 30, height: 45, objectFit: 'cover', borderRadius: radius.md, display: 'block' }} />
      ) : (
        <span aria-hidden style={{ width: 30, height: 45, borderRadius: radius.md, background: alpha(token.muted, 0.16) }} />
      )}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, color: token.text, fontFamily: font.body, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {film.title}{film.year ? ` · ${film.year}` : ''}
        </div>
        <div style={{ fontSize: 10, color: token.muted, fontFamily: font.mono, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detail}</div>
      </div>
      <div style={{ justifySelf: 'end' }}><StatusPill phase={creditPhase(film.status)} /></div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 12, color: token.muted, padding: '12px 0' }}>{children}</div>;
}

const panel: React.CSSProperties = {
  background: token.surface,
  border: `1px solid ${token.hairline}`,
  borderRadius: radius.md,
  padding: 18,
};

const backLink: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  minHeight: 24,
  marginBottom: 16,
  color: token.muted,
  fontSize: 11,
  fontFamily: font.body,
  textDecoration: 'none',
};

const showMore: React.CSSProperties = {
  alignSelf: 'flex-start',
  minHeight: 24,
  padding: 0,
  background: 'none',
  border: 'none',
  color: token.muted,
  fontFamily: font.body,
  fontSize: 11,
  textDecoration: 'underline',
  cursor: 'pointer',
};
