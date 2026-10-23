import { crewRoleLabel, crewRoleDepartment, crewRoleOrder } from '@/lib/crewRoles';

export interface CreditFilm {
  id: number;
  title: string;
  year: number | null;
  poster_url: string | null;
  status: string;
}

export interface CrewCredit {
  film: CreditFilm;
  role: string;
  role_label: string;
  department: string;
  role_order: number;
}

export interface ActingCredit {
  film: CreditFilm;
  character_name: string;
  billing_order: number;
}

export interface PersonCredits {
  acting: ActingCredit[];
  crew: CrewCredit[];
  known_for: CreditFilm[];
  stats: {
    credits: number;
    films: number;
    acting: number;
    crew: number;
  };
}

export interface RawCrewCredit {
  role: string;
  film: CreditFilm;
}

export interface RawActingCredit {
  character_name: string;
  billing_order: number;
  film: CreditFilm;
}

function isPublicStatus(status: string): boolean {
  return status === 'published' || status === 'public';
}

function uniqueFilms(credits: PersonCredits): CreditFilm[] {
  const map = new Map<number, CreditFilm & { score: number }>();
  for (const credit of credits.crew) {
    const prev = map.get(credit.film.id);
    const score = credit.role_order;
    if (!prev || score < prev.score) map.set(credit.film.id, { ...credit.film, score });
  }
  for (const credit of credits.acting) {
    const prev = map.get(credit.film.id);
    const score = 500 + credit.billing_order;
    if (!prev || score < prev.score) map.set(credit.film.id, { ...credit.film, score });
  }
  return [...map.values()]
    .sort((a, b) => {
      const pub = Number(isPublicStatus(b.status)) - Number(isPublicStatus(a.status));
      if (pub !== 0) return pub;
      const year = (b.year || 0) - (a.year || 0);
      if (year !== 0) return year;
      if (a.score !== b.score) return a.score - b.score;
      return a.title.localeCompare(b.title);
    })
    .map(({ score: _score, ...film }) => { void _score; return film; });
}

export function buildPersonCredits(crewRows: RawCrewCredit[], castRows: RawActingCredit[]): PersonCredits {
  const crew: CrewCredit[] = crewRows
    .map((row) => ({
      film: row.film,
      role: row.role,
      role_label: crewRoleLabel(row.role),
      department: crewRoleDepartment(row.role),
      role_order: crewRoleOrder(row.role),
    }))
    .sort((a, b) => a.role_order - b.role_order || (b.film.year || 0) - (a.film.year || 0) || a.film.title.localeCompare(b.film.title));

  const acting: ActingCredit[] = castRows
    .slice()
    .sort((a, b) => a.billing_order - b.billing_order || (b.film.year || 0) - (a.film.year || 0) || a.film.title.localeCompare(b.film.title));

  const credits: PersonCredits = {
    acting,
    crew,
    known_for: [],
    stats: {
      credits: crew.length + acting.length,
      films: 0,
      acting: acting.length,
      crew: crew.length,
    },
  };
  const films = uniqueFilms(credits);
  credits.stats.films = films.length;
  credits.known_for = films.slice(0, 4);
  return credits;
}

export function spotlightRole(credits: PersonCredits, department?: string | null): string {
  const labels = [...new Set(credits.crew.map((credit) => credit.role_label))];
  if (labels.length > 0) return labels.slice(0, 2).join(', ');
  if (credits.acting.length > 0) return 'Actor';
  return department || '';
}

export function spotlightFilmIds(credits: PersonCredits, limit = 2): number[] {
  return credits.known_for.slice(0, limit).map((film) => film.id);
}
