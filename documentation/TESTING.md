# Tests

## Stack

Le projet utilise :

- Vitest comme moteur de tests ;
- React Testing Library pour rendre les composants ;
- `@testing-library/jest-dom` pour les assertions DOM ;
- `@testing-library/user-event` pour les interactions utilisateur ;
- jsdom comme environnement navigateur simule.

La configuration se trouve dans `vite.config.ts`. jsdom est l'environnement par
defaut et `tests/setup.ts` charge les matchers `jest-dom` puis nettoie le DOM apres
chaque test. Les tests de session demandent explicitement l'environnement Node.

Les fonctions Vitest (`describe`, `it`, `expect`, `vi`) sont importees dans chaque
fichier. Ce choix rend les dependances du test visibles et facilite le typage et
l'autocompletion TypeScript.

## Commandes

```bash
# Une execution, adaptee a la CI
npm test

# Relance automatique pendant le developpement
npm run test:watch

# Verification TypeScript de l'application et des tests
npm run typecheck
```

La CI execute le lint, le typecheck, les tests, puis le build de production.

## Organisation

Les tests unitaires sont colocalises avec le code teste :

```text
src/components/Button.tsx
src/components/Button.test.tsx
src/lib/display.ts
src/lib/display.test.ts
```

Le dossier `tests/` contient la configuration partagee et les tests d'integration
qui traversent plusieurs modules. Les futurs tests navigateur Playwright devront
etre ranges dans un dossier `e2e/` distinct.

## Conventions

Un test suit la structure Arrange, Act, Assert :

1. preparer les donnees, les mocks et le rendu ;
2. effectuer l'action avec `userEvent` ;
3. verifier le resultat observable avec `expect`.

Les tests de composants doivent reproduire le point de vue utilisateur :

- chercher d'abord par role et nom accessible avec `getByRole` ;
- utiliser `getByLabelText` pour les champs de formulaire ;
- utiliser `findBy...` ou `waitFor` lorsqu'un resultat est asynchrone ;
- verifier le texte, l'etat accessible ou la navigation ;
- eviter les classes CSS, le state interne et `data-testid` quand une requete
  accessible est possible.

Chaque test doit decrire un comportement. Les variantes conditionnelles, les cas
limites et les erreurs importantes sont testes separement.

## Couverture actuelle

Les tests unitaires couvrent notamment :

- `Button` : clic, etat desactive et rendu en lien ;
- `TextField` : libelle, saisie, erreur et mode multiligne ;
- `ConfirmDialog` : semantique accessible et actions ;
- les routes publiques, protegees et reservees aux invites ;
- le formatage des donnees d'affichage ;
- l'identification du proprietaire d'un article et les droits de gestion.

Les tests d'integration de session couvrent le renouvellement du token, les
requetes concurrentes, l'invalidation, la deconnexion et les erreurs 429 avec
des reponses Axios simulees.

## Limites

jsdom ne remplace pas un navigateur reel. Les cookies HttpOnly, CORS, la rotation
du refresh token et les parcours complets avec le backend devront etre verifies
par des tests E2E Playwright contre une base de donnees de test isolee.
