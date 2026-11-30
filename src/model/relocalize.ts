import { DICTS, LANGS, type Lang } from '../i18n';
import { NAMES, VILLA_NAMES } from './sample';
import type { Project } from './types';

type Table = Record<Lang, Record<string, string>>;

/** If `name` is the default text for `key` in any language, return it in `lang`; otherwise keep the user's own name. */
function swap(name: string, table: Table, key: string, lang: Lang): string {
  return LANGS.some((l) => table[l][key] === name) ? table[lang][key] ?? name : name;
}

/**
 * Re-labels default names (sample projects, "New project", rooms named after their type) in another language.
 * Names the user typed themselves are left alone.
 */
export function relocalize(p: Project, lang: Lang): Project {
  const sample: Table | null = p.id === 'villa' ? VILLA_NAMES : p.id === 'sample' ? NAMES : null;
  const untitled = Object.fromEntries(LANGS.map((l) => [l, { u: DICTS[l].untitled }])) as unknown as Table;
  const types = Object.fromEntries(LANGS.map((l) => [l, DICTS[l].roomTypes as Record<string, string>])) as unknown as Table;
  const name = sample ? swap(p.name, sample, 'name', lang) : swap(p.name, untitled, 'u', lang);
  const rooms = p.rooms.map((r) => {
    let n = sample ? swap(r.name, sample, r.id, lang) : r.name;
    if (n === r.name) n = swap(r.name, types, r.type, lang);
    return n === r.name ? r : { ...r, name: n };
  });
  return name === p.name && rooms.every((r, i) => r === p.rooms[i]) ? p : { ...p, name, rooms };
}
