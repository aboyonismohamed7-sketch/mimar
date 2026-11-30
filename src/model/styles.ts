import type { StyleId } from './types';

export type StyleDef = {
  /** Floor finish used in 3D */
  floorKind: 'tiles' | 'wood' | 'marble';
  tilePer: number;
  floor: string;
  wall: string;
  accent: string;
  wood: string;
  fabric: string;
  palette: string[];
};

export const STYLES: Record<StyleId, StyleDef> = {
  modern: { floorKind: 'tiles', tilePer: 1.67, floor: '#b9b4ab', wall: '#efece6', accent: '#2f3640', wood: '#7a5c45', fabric: '#4b5563', palette: ['#efece6', '#b9b4ab', '#2f3640', '#c49a6c'] },
  scandi: { floorKind: 'wood', tilePer: 1, floor: '#d8c3a0', wall: '#f6f3ee', accent: '#9bb0a5', wood: '#c9a77c', fabric: '#d9d4cc', palette: ['#f6f3ee', '#d8c3a0', '#9bb0a5', '#e7c9b0'] },
  classic: { floorKind: 'marble', tilePer: 1.25, floor: '#8a5a3b', wall: '#efe3cf', accent: '#7b2d26', wood: '#5b3a24', fabric: '#a77b4f', palette: ['#efe3cf', '#8a5a3b', '#7b2d26', '#c8a96a'] },
  industrial: { floorKind: 'tiles', tilePer: 1, floor: '#7d7f82', wall: '#b6a89a', accent: '#1f2329', wood: '#5a4636', fabric: '#3c3f44', palette: ['#b6a89a', '#7d7f82', '#1f2329', '#a0522d'] },
  oriental: { floorKind: 'tiles', tilePer: 3, floor: '#c9b28c', wall: '#f1e6d2', accent: '#1d6b6b', wood: '#7a4a2a', fabric: '#b5482f', palette: ['#f1e6d2', '#c9b28c', '#1d6b6b', '#b5482f'] },
  minimal: { floorKind: 'marble', tilePer: 1.25, floor: '#e4e1dc', wall: '#fbfaf8', accent: '#9aa3ad', wood: '#d2c2ad', fabric: '#e9e6e1', palette: ['#fbfaf8', '#e4e1dc', '#9aa3ad', '#d2c2ad'] },
};

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];

/** Fill colour of a room on the 2D plan, by type. */
export const ROOM_TINT: Record<string, string> = {
  living: '#3fb8e0', bedroom: '#8b7cf6', kitchen: '#f5a524', bath: '#22c3a6', corridor: '#94a3b8',
  balcony: '#84cc16', office: '#f472b6', storage: '#a8a29e', other: '#64748b',
};
