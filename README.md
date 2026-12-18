# Easy Dress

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
- **Profil** : tailles, morphologie, styles et ville (bouton « Profil » sur l'accueil).
- **Tenues** : choisis l'occasion, la date et ton budget. L'app compose une tenue avec ta penderie
  et propose des pièces à acheter avec leur lien. « Je l'ai acheté » ajoute la pièce à ta penderie.
  Sans IA, la tenue est composée depuis la penderie seulement.

## Analyse automatique par l'IA (optionnelle)

Quand Supabase est configuré, la photo est envoyée à la fonction `supabase/functions/analyze-garment`,
qui demande à Claude de remplir les tags, et les tenues passent par `suggest-outfit`, qui cherche
les pièces à acheter sur le web. La clé Anthropic ne quitte jamais le serveur.

1. Crée un projet sur supabase.com.
2. `npx supabase functions deploy analyze-garment` puis `npx supabase functions deploy suggest-outfit`
3. `npx supabase secrets set ANTHROPIC_API_KEY=...`
4. Copie `.env.example` en `.env` avec l'URL et la clé « anon » du projet.

## Vérifications

```bash
npm run typecheck
npm run lint
```
