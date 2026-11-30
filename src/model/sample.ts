import type { Project } from './types';

const NAMES = {
  en: { name: 'Sample apartment', liv: 'Living', kit: 'Kitchen', din: 'Dining', cor: 'Corridor', mb: 'Master bedroom', bth1: 'Bath', bth2: 'Guest WC', b2: 'Bedroom 2', bal: 'Balcony' },
  ar: { name: 'شقة نموذجية', liv: 'الصالون', kit: 'المطبخ', din: 'السفرة', cor: 'الممر', mb: 'غرفة النوم الرئيسية', bth1: 'الحمّام', bth2: 'حمّام الضيوف', b2: 'غرفة نوم 2', bal: 'البرندة' },
  he: { name: 'דירה לדוגמה', liv: 'סלון', kit: 'מטבח', din: 'פינת אוכל', cor: 'מסדרון', mb: 'חדר שינה הורים', bth1: 'אמבטיה', bth2: 'שירותי אורחים', b2: 'חדר שינה 2', bal: 'מרפסת' },
};

/** A 3-bedroom apartment (~114 m²) to start from, named in the given language. */
export function sampleProject(lang: 'en' | 'ar' | 'he' = 'en'): Project {
  const n = NAMES[lang];
  const p = sampleBase();
  return { ...p, name: n.name, rooms: p.rooms.map((r) => ({ ...r, name: n[r.id as keyof typeof n] ?? r.name })) };
}

function sampleBase(): Project {
  return {
    id: 'sample',
    name: 'Sample apartment',
    floors: 1,
    floorHeight: 3,
    style: 'modern',
    updatedAt: Date.now(),
    rooms: [
      { id: 'liv', name: 'Living', type: 'living', x: 0, y: 0, w: 6, d: 5, style: 'modern' },
      { id: 'kit', name: 'Kitchen', type: 'kitchen', x: 6, y: 0, w: 4, d: 3.5, style: 'modern' },
      { id: 'din', name: 'Dining', type: 'living', x: 6, y: 3.5, w: 4, d: 1.5, style: 'modern' },
      { id: 'cor', name: 'Corridor', type: 'corridor', x: 0, y: 5, w: 10, d: 1.4 },
      { id: 'mb', name: 'Master bedroom', type: 'bedroom', x: 0, y: 6.4, w: 4.2, d: 4, style: 'scandi' },
      { id: 'bth1', name: 'Bath', type: 'bath', x: 4.2, y: 6.4, w: 2, d: 2.2, style: 'minimal' },
      { id: 'bth2', name: 'Guest WC', type: 'bath', x: 4.2, y: 8.6, w: 2, d: 1.8, style: 'minimal' },
      { id: 'b2', name: 'Bedroom 2', type: 'bedroom', x: 6.2, y: 6.4, w: 3.8, d: 4, style: 'scandi' },
      { id: 'bal', name: 'Balcony', type: 'balcony', x: 0, y: -1.6, w: 6, d: 1.6 },
    ],
    openings: [
      { id: 'o1', roomId: 'liv', side: 'n', offset: 3, width: 2.4, height: 2.2, sill: 0, kind: 'door' },
      { id: 'o2', roomId: 'liv', side: 'w', offset: 2.5, width: 1.8, height: 1.4, sill: 0.9, kind: 'window' },
      { id: 'o3', roomId: 'kit', side: 'e', offset: 1.75, width: 1.2, height: 1.2, sill: 1.1, kind: 'window' },
      { id: 'o4', roomId: 'kit', side: 'n', offset: 2, width: 1.2, height: 1.2, sill: 1.1, kind: 'window' },
      { id: 'o5', roomId: 'liv', side: 's', offset: 3, width: 1.2, height: 2.1, sill: 0, kind: 'door' },
      { id: 'o6', roomId: 'mb', side: 'n', offset: 2, width: 0.9, height: 2.1, sill: 0, kind: 'door' },
      { id: 'o7', roomId: 'mb', side: 'w', offset: 2, width: 1.6, height: 1.3, sill: 1, kind: 'window' },
      { id: 'o8', roomId: 'bth1', side: 'n', offset: 1, width: 0.8, height: 2.1, sill: 0, kind: 'door' },
      { id: 'o9', roomId: 'b2', side: 'n', offset: 1.9, width: 0.9, height: 2.1, sill: 0, kind: 'door' },
      { id: 'o10', roomId: 'b2', side: 'e', offset: 2, width: 1.6, height: 1.3, sill: 1, kind: 'window' },
      { id: 'o11', roomId: 'b2', side: 's', offset: 1.9, width: 1.4, height: 1.3, sill: 1, kind: 'window' },
      { id: 'o12', roomId: 'cor', side: 'e', offset: 0.7, width: 1, height: 2.2, sill: 0, kind: 'door' },
      { id: 'o13', roomId: 'bth2', side: 'w', offset: 0.9, width: 0.8, height: 2.1, sill: 0, kind: 'door' },
      { id: 'o14', roomId: 'mb', side: 's', offset: 2.1, width: 1.4, height: 1.3, sill: 1, kind: 'window' },
    ],
  };
}

export function emptyProject(name: string): Project {
  return { id: Math.random().toString(36).slice(2, 9), name, floors: 1, floorHeight: 3, style: 'modern', updatedAt: Date.now(), rooms: [], openings: [] };
}
