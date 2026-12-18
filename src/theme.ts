import { Platform } from 'react-native';

// Charte graphique Easy Dress (V1)
export const colors = {
  ivory: '#F7F4EF', // fond
  ink: '#0B131F', // bleu nuit : texte, boutons (couleur du logo)
  gold: '#D9A66D', // or : accent décoratif (barres, détails sur bleu nuit)
  goldText: '#7E5B30', // or foncé : accent pour du texte sur fond clair
  linen: '#EFE4D3', // champagne : cartes, fonds photo, puces
  muted: '#5E6573', // texte secondaire
  line: '#E6DFD3', // séparateurs
  white: '#FFFFFF',
};

/** Police serif du système, pour le nom de l'app et les grands titres. */
export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' });

export const radius = { chip: 999, card: 20, image: 12 };
export const spacing = { xs: 8, sm: 12, md: 16, lg: 24, xl: 32 };

export const type = {
  eyebrow: { fontSize: 12, letterSpacing: 2, textTransform: 'uppercase' as const, color: colors.muted, fontWeight: '600' as const },
  title: { fontSize: 34, color: colors.ink, fontWeight: '400' as const, fontFamily: serif },
};
