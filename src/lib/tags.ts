// Tag keys stored in the database. Their labels live in i18n.ts, one per language.
export const CATEGORIES = ['tops', 'bottoms', 'dresses', 'outerwear', 'shoes', 'accessories'] as const;
export const COLORS = [
  'black', 'white', 'cream', 'beige', 'camel', 'brown', 'grey',
  'blue', 'navy', 'green', 'red', 'pink', 'yellow', 'print',
] as const;
export const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;
export const OCCASIONS = ['everyday', 'work', 'evening', 'sport', 'ceremony', 'weekend'] as const;
export const EVENTS = ['evening', 'work', 'interview', 'wedding', 'date', 'weekend', 'sport'] as const;

export type Category = (typeof CATEGORIES)[number];

/** French labels used before version 3 of the database, mapped to the new keys. */
export const LEGACY_FR: Record<string, string> = {
  Hauts: 'tops', Bas: 'bottoms', Robes: 'dresses', Vestes: 'outerwear', Chaussures: 'shoes', Accessoires: 'accessories',
  Noir: 'black', Blanc: 'white', Crème: 'cream', Beige: 'beige', Camel: 'camel', Marron: 'brown', Gris: 'grey',
  Bleu: 'blue', Marine: 'navy', Vert: 'green', Rouge: 'red', Rose: 'pink', Jaune: 'yellow', Imprimé: 'print',
  Printemps: 'spring', Été: 'summer', Automne: 'fall', Hiver: 'winter',
  Quotidien: 'everyday', Bureau: 'work', Soirée: 'evening', Sport: 'sport', Cérémonie: 'ceremony', 'Week-end': 'weekend',
  Entretien: 'interview', Mariage: 'wedding', 'Rendez-vous': 'date',
  Femme: 'women', Homme: 'men', Neutre: 'neutral',
  Triangle: 'pear', 'Triangle inversé': 'invertedTriangle', Rectangle: 'rectangle', Sablier: 'hourglass', Ovale: 'oval',
  'Je ne sais pas': 'unsure',
  Classique: 'classic', Minimaliste: 'minimalist', Chic: 'chic', Casual: 'casual', Bohème: 'boho',
  Streetwear: 'streetwear', Rock: 'rock', Sportswear: 'sportswear',
};

export const fromLegacy = (v: string) => LEGACY_FR[v] ?? v;
