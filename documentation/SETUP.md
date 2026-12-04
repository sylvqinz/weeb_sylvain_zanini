# Setup

## Stack technique

- React `19`
- TypeScript
- Vite
- React Router
- Axios
- Tailwind CSS
- React Icons

## Scripts npm

Le fichier `package.json` expose ces scripts :

```bash
npm run dev
npm run build
npm run lint
npm run typecheck
npm test
npm run test:watch
npm run preview
```

## Lancer le projet

1. Installer les dependances :

```bash
npm install
```

2. Configurer l'URL de l'API si besoin dans `.env` :

```txt
VITE_API_URL=http://localhost:8000
```

3. Demarrer le serveur Vite :

```bash
npm run dev
```

## Verification

Le lint se lance avec :

```bash
npm run lint
```

Le build de production se lance avec :

```bash
npm run build
```

Le build execute `vite build --mode production`. Le build staging est disponible
avec `npm run build:staging`. La verification TypeScript de l'application et des
tests se lance avec `npm run typecheck`.

Les tests se lancent une fois avec `npm test`, ou en mode interactif avec
`npm run test:watch`. Vitest utilise `jsdom` par defaut pour les composants React
et React Testing Library est initialise dans `tests/setup.ts`. Les tests de
regression de session utilisent explicitement l'environnement Node et le vrai
client API avec des reponses Axios simulees : refresh, concurrence, invalidation,
deconnexion et erreurs 429. Ils sont aussi executes dans la CI et ne remplacent
pas les tests navigateur avec les cookies reels sur staging.

Les conventions et la repartition des tests sont detaillees dans `TESTING.md`.

