/**
 * The values a rule card can name in FC 27, from FTR-DRAFT-2-C7. This is data: change it together
 * with CARD_VALUES_VERSION. An ID is stored with a room, so never reuse or rename one.
 */
export const CARD_VALUES_VERSION = 'fc27-1';

export interface Value {
  id: string;
  name: string;
}

/** Both ends are included. */
type Range = readonly [number, number];

const rating: Range = [74, 90];

export const CARD_VALUES = {
  genders: ['male', 'female'],
  qualities: ['gold', 'silver', 'bronze'],
  leagues: {
    male: [
      { id: 'premier-league', name: 'Premier League' },
      { id: 'laliga-ea-sports', name: 'LALIGA EA SPORTS' },
      { id: 'bundesliga', name: 'Bundesliga' },
      { id: 'serie-a', name: 'Serie A' },
      { id: 'ligue-1', name: 'Ligue 1' },
      { id: 'liga-portugal', name: 'Liga Portugal' },
      { id: 'eredivisie', name: 'Eredivisie' },
      { id: 'super-lig', name: 'Süper Lig' },
      { id: 'mls', name: 'MLS' },
      { id: 'roshn-saudi-league', name: 'ROSHN Saudi League' },
    ],
    female: [
      { id: 'womens-super-league', name: "Women's Super League" },
      { id: 'liga-f', name: 'Liga F' },
      { id: 'frauen-bundesliga', name: 'Frauen-Bundesliga' },
      { id: 'premiere-ligue', name: 'Première Ligue' },
      { id: 'nwsl', name: 'NWSL' },
    ],
  },
  nations: [
    { id: 'spain', name: 'Spain' },
    { id: 'argentina', name: 'Argentina' },
    { id: 'france', name: 'France' },
    { id: 'england', name: 'England' },
    { id: 'portugal', name: 'Portugal' },
    { id: 'brazil', name: 'Brazil' },
    { id: 'morocco', name: 'Morocco' },
    { id: 'belgium', name: 'Belgium' },
    { id: 'netherlands', name: 'Netherlands' },
    { id: 'colombia', name: 'Colombia' },
    { id: 'germany', name: 'Germany' },
    { id: 'switzerland', name: 'Switzerland' },
    { id: 'mexico', name: 'Mexico' },
    { id: 'italy', name: 'Italy' },
    { id: 'croatia', name: 'Croatia' },
    { id: 'usa', name: 'USA' },
    { id: 'japan', name: 'Japan' },
    { id: 'senegal', name: 'Senegal' },
    { id: 'norway', name: 'Norway' },
    { id: 'uruguay', name: 'Uruguay' },
    { id: 'denmark', name: 'Denmark' },
    { id: 'austria', name: 'Austria' },
    { id: 'iran', name: 'Iran' },
    { id: 'ecuador', name: 'Ecuador' },
    { id: 'canada', name: 'Canada' },
    { id: 'ukraine', name: 'Ukraine' },
  ],
  maxRating: rating,
  stats: ['PAC', 'SHO', 'PAS', 'DRI', 'DEF', 'PHY'],
  statLimit: rating,
  minHeight: [185, 196] as Range,
  maxHeight: [165, 175] as Range,
  playstyles: {
    outfield: [
      { id: 'finesse-shot', name: 'Finesse Shot' },
      { id: 'low-driven-shot', name: 'Low Driven Shot' },
      { id: 'power-shot', name: 'Power Shot' },
      { id: 'gamechanger', name: 'Gamechanger' },
      { id: 'precision-header', name: 'Precision Header' },
      { id: 'dead-ball', name: 'Dead Ball' },
      { id: 'chip-shot', name: 'Chip Shot' },
      { id: 'acrobatic', name: 'Acrobatic' },
      { id: 'incisive-pass', name: 'Incisive Pass' },
      { id: 'pinged-pass', name: 'Pinged Pass' },
      { id: 'tiki-taka', name: 'Tiki Taka' },
      { id: 'inventive', name: 'Inventive' },
      { id: 'whipped-pass', name: 'Whipped Pass' },
      { id: 'long-ball-pass', name: 'Long Ball Pass' },
      { id: 'rapid', name: 'Rapid' },
      { id: 'technical', name: 'Technical' },
      { id: 'trickster', name: 'Trickster' },
      { id: 'first-touch', name: 'First Touch' },
      { id: 'press-proven', name: 'Press Proven' },
      { id: 'anticipate', name: 'Anticipate' },
      { id: 'intercept', name: 'Intercept' },
      { id: 'jockey', name: 'Jockey' },
      { id: 'aerial-fortress', name: 'Aerial Fortress' },
      { id: 'block', name: 'Block' },
      { id: 'slide-tackle', name: 'Slide Tackle' },
      { id: 'quick-step', name: 'Quick Step' },
      { id: 'bruiser', name: 'Bruiser' },
      { id: 'enforcer', name: 'Enforcer' },
      { id: 'relentless', name: 'Relentless' },
      { id: 'long-throw', name: 'Long Throw' },
    ],
    goalkeeper: [
      { id: 'footwork', name: 'Footwork' },
      { id: '1v1-close-down', name: '1v1 Close Down' },
      { id: 'deflector', name: 'Deflector' },
      { id: 'far-reach', name: 'Far Reach' },
      { id: 'cross-claimer', name: 'Cross Claimer' },
      { id: 'far-throw', name: 'Far Throw' },
    ],
  },
} as const;
