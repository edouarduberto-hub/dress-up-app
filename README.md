# Easy Dress

App mobile (iPhone et Android) de garde-robe et de stylisme, construite avec Expo.

## Lancer l'app

```bash
npm install
npx expo start
```

Scanne le QR code avec l'app **Expo Go** sur ton téléphone.

## Ce qui existe

L'app est en anglais par défaut, avec le français au choix dans **Settings / Réglages**.

- **Home** : accès rapide au créateur de look et à la penderie.
- **Wardrobe** : tes vêtements en photo, filtrables par type. Appui long pour retirer un vêtement.
- **Add a piece** : photo (appareil ou galerie), puis type, couleur, saisons et occasions.
  Les données restent sur le téléphone (SQLite). Les tags sont stockés sous forme de clés
  (`tops`, `evening`…) et traduits à l'affichage (`src/lib/i18n.ts`).
- **Profile** : tailles, morphologie et styles (bouton « Profile » sur l'accueil).
- **Looks** : une silhouette avec cinq emplacements (veste, haut ou robe, bas, chaussures, accessoire).
  Tu poses les pièces de ta penderie que tu veux porter, tu choisis la source (ta penderie, du neuf,
  ou les deux) et ton budget, puis « Complete my look » propose jusqu'à trois idées par emplacement
  vide, avec lien, boutique et adresse. Le total des achats choisis reste dans le budget.
  « I bought it » ajoute la pièce à ta penderie.
  « Try it on me » habille ta photo (ajoutée dans le profil) avec le look, au centre du personnage,
  grâce à l'essayage virtuel FASHN (fonction `try-on`, haut, bas, robe et veste ; pas encore les
  chaussures ni les accessoires). Environ 0,075 $ par pièce essayée. Chaque nouvelle photo est
  vérifiée par la fonction `check-photo` (corps entier, de face, seul, bien éclairé), avec des conseils
  pour la reprendre. Toucher sa photo (profil ou personnage) permet de la changer. On peut aussi
  ne donner qu'une photo du visage : la fonction `generate-body` (FASHN « face to model », environ
  0,075 $) crée une photo en pied à partir du sexe, de la taille et des mensurations du profil.
- **Settings** : langue, ville pour les achats (Manhattan par défaut) et devise (dollar par défaut).

## Analyse automatique par l'IA (optionnelle)

Quand Supabase est configuré, la photo est envoyée à la fonction `supabase/functions/analyze-garment`,
qui demande à Claude de remplir les tags, et les looks passent par `suggest-outfit`, qui cherche
les pièces à acheter sur le web, d'abord dans les boutiques de la ville choisie. La clé Anthropic ne quitte jamais le serveur.

1. Crée un projet sur supabase.com.
2. `npx supabase functions deploy analyze-garment` puis `npx supabase functions deploy suggest-outfit`
3. `npx supabase secrets set ANTHROPIC_API_KEY=...` et, pour l'essayage, `FASHN_API_KEY=...`
   (ou dans le tableau de bord : Edge Functions > Secrets). Déploie aussi `try-on` et `generate-body`.
4. Copie `.env.example` en `.env` avec l'URL et la clé « anon » du projet.

## Vérifications

```bash
npm run typecheck
npm run lint
```
