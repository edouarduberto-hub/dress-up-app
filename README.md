# Dress Up

App mobile (iPhone et Android) de garde-robe et de stylisme, construite avec Expo.

## Lancer l'app

```bash
npm install
npx expo start
```

Scanne le QR code avec l'app **Expo Go** sur ton téléphone.

## Ce qui existe

- **Accueil** : accès rapide à la création de tenue et à la penderie.
- **Penderie** : tes vêtements en photo, filtrables par type. Appui long pour retirer un vêtement.
- **Ajouter un vêtement** : photo (appareil ou galerie), puis type, couleur, saisons et occasions.
  Les données restent sur le téléphone (SQLite).
- **Tenues** : à venir (étape 3).

## Analyse automatique par l'IA (optionnelle)

Quand Supabase est configuré, la photo est envoyée à la fonction `supabase/functions/analyze-garment`,
qui demande à Claude de remplir les tags. La clé Anthropic ne quitte jamais le serveur.

1. Crée un projet sur supabase.com.
2. `npx supabase functions deploy analyze-garment`
3. `npx supabase secrets set ANTHROPIC_API_KEY=...`
4. Copie `.env.example` en `.env` avec l'URL et la clé « anon » du projet.

## Vérifications

```bash
npm run typecheck
npm run lint
```
