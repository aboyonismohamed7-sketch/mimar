import type { Opening, Project, Room } from './types';

export const NAMES = {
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

export const VILLA_NAMES = {
  en: { name: 'Sample villa (2 floors)', liv: 'Living', kit: 'Kitchen', hall: 'Hall & stairs', maj: 'Guest room', ent: 'Entrance', wc: 'Guest WC', off: 'Office',
    mb: 'Master bedroom', mbth: 'Master bath', drs: 'Dressing', b2: 'Bedroom 2', hall1: 'Upper hall', b3: 'Bedroom 3', bth2: 'Bath', fam: 'Family room', bal: 'Balcony' },
  ar: { name: 'فيلا نموذجية (طابقين)', liv: 'الصالون', kit: 'المطبخ', hall: 'الصالة والدرج', maj: 'المجلس', ent: 'المدخل', wc: 'حمّام الضيوف', off: 'المكتب',
    mb: 'غرفة النوم الرئيسية', mbth: 'حمّام رئيسي', drs: 'غرفة الملابس', b2: 'غرفة نوم 2', hall1: 'صالة الطابق الأول', b3: 'غرفة نوم 3', bth2: 'الحمّام', fam: 'الصالة العائلية', bal: 'البلكونة' },
  he: { name: 'וילה לדוגמה (2 קומות)', liv: 'סלון', kit: 'מטבח', hall: 'מבואה ומדרגות', maj: 'חדר אורחים', ent: 'כניסה', wc: 'שירותי אורחים', off: 'משרד',
    mb: 'חדר שינה הורים', mbth: 'מקלחת הורים', drs: 'חדר ארונות', b2: 'חדר שינה 2', hall1: 'מבואה עליונה', b3: 'חדר שינה 3', bth2: 'אמבטיה', fam: 'חדר משפחה', bal: 'מרפסת' },
};

/** A two-floor villa (~220 m²): living spaces downstairs, bedrooms upstairs. */
export function sampleVilla(lang: 'en' | 'ar' | 'he' = 'en'): Project {
  const n = VILLA_NAMES[lang];
  const R = (id: keyof typeof n, type: Room['type'], x: number, y: number, w: number, d: number, floor: number, style: Project['style'] = 'modern'): Room =>
    ({ id, name: n[id], type, x, y, w, d, floor, style });
  const O = (id: string, roomId: string, side: Opening['side'], offset: number, kind: Opening['kind'], width = kind === 'door' ? 0.9 : 1.6, height = kind === 'door' ? 2.1 : 1.4, sill = kind === 'door' ? 0 : 0.9): Opening =>
    ({ id, roomId, side, offset, width, height, sill, kind });
  return {
    id: 'villa',
    name: n.name,
    floors: 2,
    floorHeight: 3.2,
    style: 'modern',
    updatedAt: Date.now(),
    rooms: [
      R('liv', 'living', 0, 0, 6, 5, 0),
      R('kit', 'kitchen', 6, 0, 5, 5, 0),
      R('hall', 'corridor', 0, 5, 11, 1.6, 0),
      R('maj', 'living', 0, 6.6, 4.5, 3.4, 0, 'oriental'),
      R('ent', 'corridor', 4.5, 6.6, 2, 3.4, 0),
      R('wc', 'bath', 6.5, 6.6, 1.5, 3.4, 0, 'minimal'),
      R('off', 'office', 8, 6.6, 3, 3.4, 0),
      R('mb', 'bedroom', 0, 0, 5.5, 5, 1, 'scandi'),
      R('mbth', 'bath', 5.5, 0, 2, 3, 1, 'minimal'),
      R('drs', 'storage', 5.5, 3, 2, 2, 1),
      R('b2', 'bedroom', 7.5, 0, 3.5, 5, 1, 'scandi'),
      R('hall1', 'corridor', 0, 5, 11, 1.6, 1),
      R('b3', 'bedroom', 0, 6.6, 4.5, 3.4, 1, 'scandi'),
      R('bth2', 'bath', 4.5, 6.6, 2, 3.4, 1, 'minimal'),
      R('fam', 'living', 6.5, 6.6, 4.5, 3.4, 1),
      R('bal', 'balcony', 0, -1.6, 5.5, 1.6, 1),
    ],
    openings: [
      // ground floor
      O('g1', 'liv', 'n', 3, 'window', 3, 1.6, 0.8),
      O('g2', 'liv', 'w', 2.5, 'window', 1.8),
      O('g3', 'liv', 's', 3, 'door', 1.6, 2.2),
      O('g4', 'kit', 'n', 2.5, 'window', 2),
      O('g5', 'kit', 'e', 2.5, 'window', 1.4),
      O('g6', 'kit', 's', 2.5, 'door', 1.2, 2.2),
      O('g7', 'maj', 'w', 1.7, 'window', 1.6),
      O('g8', 'maj', 's', 2.25, 'window', 2),
      O('g9', 'maj', 'n', 2.25, 'door', 1, 2.2),
      O('g10', 'ent', 's', 1, 'door', 1.6, 2.4),
      O('g11', 'ent', 'n', 1, 'door', 1.4, 2.4),
      O('g12', 'wc', 'n', 0.75, 'door', 0.8),
      O('g13', 'wc', 's', 0.75, 'window', 0.6, 0.6, 1.6),
      O('g14', 'off', 'n', 1.5, 'door'),
      O('g15', 'off', 's', 1.5, 'window', 1.6),
      O('g16', 'off', 'e', 1.7, 'window', 1.2),
      O('g17', 'hall', 'w', 0.8, 'window', 0.9),
      // first floor
      O('f1', 'mb', 'n', 2.75, 'door', 2, 2.3),
      O('f2', 'mb', 'w', 2.5, 'window', 1.6),
      O('f3', 'mb', 's', 2.75, 'door'),
      O('f4', 'mbth', 'w', 1.5, 'door', 0.8),
      O('f5', 'mbth', 'n', 1, 'window', 0.8, 0.6, 1.5),
      O('f6', 'drs', 'w', 1, 'door', 0.8),
      O('f7', 'b2', 'n', 1.75, 'window', 1.6),
      O('f8', 'b2', 'e', 2.5, 'window', 1.4),
      O('f9', 'b2', 's', 1.75, 'door'),
      O('f10', 'b3', 'n', 2.25, 'door'),
      O('f11', 'b3', 's', 2.25, 'window', 1.8),
      O('f12', 'b3', 'w', 1.7, 'window', 1.2),
      O('f13', 'bth2', 'n', 1, 'door', 0.8),
      O('f14', 'bth2', 's', 1, 'window', 0.6, 0.6, 1.6),
      O('f15', 'fam', 'n', 2.25, 'door', 1.2, 2.2),
      O('f16', 'fam', 's', 2.25, 'window', 2.4, 1.6, 0.6),
      O('f17', 'fam', 'e', 1.7, 'window', 1.4),
      O('f18', 'hall1', 'e', 0.8, 'window', 0.9),
    ],
  };
}
