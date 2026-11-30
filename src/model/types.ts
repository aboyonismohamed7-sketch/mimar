// All lengths are in metres. Plan coordinates: x to the right, y downwards (as drawn on paper).

export type RoomType = 'living' | 'bedroom' | 'kitchen' | 'bath' | 'corridor' | 'balcony' | 'office' | 'storage' | 'other';
export type Side = 'n' | 's' | 'e' | 'w';
export type StyleId = 'modern' | 'scandi' | 'classic' | 'industrial' | 'oriental' | 'minimal';

export type Room = {
  id: string;
  name: string;
  type: RoomType;
  x: number;
  y: number;
  w: number; // along x
  d: number; // along y
  style?: StyleId;
  /** Floor index: 0 = ground. Missing means 0. */
  floor?: number;
};

export type Opening = {
  id: string;
  roomId: string;
  side: Side;
  /** Distance from the side's start (north/south: from west end; east/west: from north end) to the opening's centre. */
  offset: number;
  width: number;
  height: number;
  sill: number;
  kind: 'door' | 'window';
};

export type Project = {
  id: string;
  name: string;
  floors: number;
  floorHeight: number;
  rooms: Room[];
  openings: Opening[];
  style: StyleId;
  updatedAt: number;
};

export type Wall = {
  /** Centre line */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  external: boolean;
  length: number;
  dir: 'h' | 'v';
};

export const uid = () => Math.random().toString(36).slice(2, 9);
