/**
 * The formation pool of FC 27, from FTR-DRAFT-4-C2. This is data: change it together with
 * FORMATIONS_VERSION. An ID is stored with a room, so never reuse or rename one.
 */
export const FORMATIONS_VERSION = 'fc27-1';

export type Position =
  'GK' | 'RB' | 'CB' | 'LB' | 'CDM' | 'CM' | 'CAM' | 'RM' | 'LM' | 'RW' | 'LW' | 'ST';

export interface Formation {
  id: string;
  name: string;
  positions: readonly Position[];
}

export const FORMATIONS: readonly Formation[] = [
  {
    id: '3-1-4-2',
    name: '3-1-4-2',
    positions: ['GK', 'CB', 'CB', 'CB', 'CDM', 'RM', 'CM', 'CM', 'LM', 'ST', 'ST'],
  },
  {
    id: '3-4-1-2',
    name: '3-4-1-2',
    positions: ['GK', 'CB', 'CB', 'CB', 'RM', 'CM', 'CM', 'LM', 'CAM', 'ST', 'ST'],
  },
  {
    id: '3-4-2-1',
    name: '3-4-2-1',
    positions: ['GK', 'CB', 'CB', 'CB', 'RM', 'CM', 'CM', 'LM', 'CAM', 'CAM', 'ST'],
  },
  {
    id: '3-4-3',
    name: '3-4-3',
    positions: ['GK', 'CB', 'CB', 'CB', 'RM', 'CM', 'CM', 'LM', 'RW', 'ST', 'LW'],
  },
  {
    id: '3-5-2',
    name: '3-5-2',
    positions: ['GK', 'CB', 'CB', 'CB', 'CDM', 'CDM', 'RM', 'LM', 'CAM', 'ST', 'ST'],
  },
  {
    id: '4-1-2-1-2',
    name: '4-1-2-1-2',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'RM', 'LM', 'CAM', 'ST', 'ST'],
  },
  {
    id: '4-1-2-1-2-v2',
    name: '4-1-2-1-2 (2)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CM', 'CM', 'CAM', 'ST', 'ST'],
  },
  {
    id: '4-1-3-2',
    name: '4-1-3-2',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'RM', 'CM', 'LM', 'ST', 'ST'],
  },
  {
    id: '4-1-4-1',
    name: '4-1-4-1',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'RM', 'CM', 'CM', 'LM', 'ST'],
  },
  {
    id: '4-2-1-3',
    name: '4-2-1-3',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CDM', 'CAM', 'RW', 'ST', 'LW'],
  },
  {
    id: '4-2-2-2',
    name: '4-2-2-2',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CDM', 'CAM', 'CAM', 'ST', 'ST'],
  },
  {
    id: '4-2-3-1',
    name: '4-2-3-1',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CDM', 'CAM', 'CAM', 'CAM', 'ST'],
  },
  {
    id: '4-2-3-1-v2',
    name: '4-2-3-1 (2)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CDM', 'RM', 'CAM', 'LM', 'ST'],
  },
  {
    id: '4-2-4',
    name: '4-2-4',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CM', 'RW', 'ST', 'ST', 'LW'],
  },
  {
    id: '4-3-1-2',
    name: '4-3-1-2',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CM', 'CM', 'CAM', 'ST', 'ST'],
  },
  {
    id: '4-3-2-1',
    name: '4-3-2-1',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CM', 'CM', 'CAM', 'CAM', 'ST'],
  },
  {
    id: '4-3-3',
    name: '4-3-3',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CM', 'CM', 'RW', 'ST', 'LW'],
  },
  {
    id: '4-3-3-v2',
    name: '4-3-3 (2)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CM', 'CM', 'RW', 'ST', 'LW'],
  },
  {
    id: '4-3-3-v3',
    name: '4-3-3 (3)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CDM', 'CM', 'RW', 'ST', 'LW'],
  },
  {
    id: '4-3-3-v4',
    name: '4-3-3 (4)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CM', 'CAM', 'RW', 'ST', 'LW'],
  },
  {
    id: '4-4-1-1-v2',
    name: '4-4-1-1 (2)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'RM', 'CM', 'CM', 'LM', 'CAM', 'ST'],
  },
  {
    id: '4-4-2',
    name: '4-4-2',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'RM', 'CM', 'CM', 'LM', 'ST', 'ST'],
  },
  {
    id: '4-4-2-v2',
    name: '4-4-2 (2)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'RM', 'CDM', 'CDM', 'LM', 'ST', 'ST'],
  },
  {
    id: '4-5-1',
    name: '4-5-1',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'RM', 'CM', 'LM', 'CAM', 'CAM', 'ST'],
  },
  {
    id: '4-5-1-v2',
    name: '4-5-1 (2)',
    positions: ['GK', 'RB', 'CB', 'CB', 'LB', 'RM', 'CM', 'CM', 'CM', 'LM', 'ST'],
  },
  {
    id: '5-2-1-2',
    name: '5-2-1-2',
    positions: ['GK', 'RB', 'CB', 'CB', 'CB', 'LB', 'CM', 'CM', 'CAM', 'ST', 'ST'],
  },
  {
    id: '5-2-3',
    name: '5-2-3',
    positions: ['GK', 'RB', 'CB', 'CB', 'CB', 'LB', 'CM', 'CM', 'RW', 'ST', 'LW'],
  },
  {
    id: '5-3-2',
    name: '5-3-2',
    positions: ['GK', 'RB', 'CB', 'CB', 'CB', 'LB', 'CDM', 'CM', 'CM', 'ST', 'ST'],
  },
  {
    id: '5-4-1',
    name: '5-4-1',
    positions: ['GK', 'RB', 'CB', 'CB', 'CB', 'LB', 'RM', 'CM', 'CM', 'LM', 'ST'],
  },
];
