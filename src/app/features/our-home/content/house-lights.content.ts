import type { HouseRoomId } from '../models/our-home.model';

export const HOUSE_MAIN_FIXTURES = [
  { id: 'ENT-L01', room: 'entrance' },
  { id: 'ENT-L02', room: 'entrance' },
  { id: 'ENT-L03', room: 'entrance' },
  { id: 'LIV-L01', room: 'living' },
  { id: 'LIV-L02', room: 'living' },
  { id: 'KIT-L01', room: 'kitchen' },
  { id: 'STU-L01', room: 'study' },
  { id: 'BED-L01', room: 'bedroom' },
  { id: 'BAL-L01', room: 'balcony' }
] as const satisfies readonly { readonly id: string; readonly room: HouseRoomId }[];

export type HouseMainFixtureId = typeof HOUSE_MAIN_FIXTURES[number]['id'];

export const INTERACTIVE_FIXTURE_BY_ROOM: Partial<Record<HouseRoomId, HouseMainFixtureId>> = {
  study: 'STU-L01',
  bedroom: 'BED-L01'
};
