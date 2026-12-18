// Listes de tags utilisées pour classer les vêtements.
export const CATEGORIES = ['Hauts', 'Bas', 'Robes', 'Vestes', 'Chaussures', 'Accessoires'] as const;
export const COLORS = ['Noir', 'Blanc', 'Crème', 'Beige', 'Camel', 'Marron', 'Gris', 'Bleu', 'Marine', 'Vert', 'Rouge', 'Rose', 'Jaune', 'Imprimé'] as const;
export const SEASONS = ['Printemps', 'Été', 'Automne', 'Hiver'] as const;
export const OCCASIONS = ['Quotidien', 'Bureau', 'Soirée', 'Sport', 'Cérémonie', 'Week-end'] as const;

export type Category = (typeof CATEGORIES)[number];
