# Authentification

L'authentification est geree par :

- `src/lib/auth.ts`
- `src/context/auth-context.ts`
- `src/context/AuthProvider.tsx`
- `src/hooks/useAuth.ts`
- les pages `Login`, `Signup`, `ResetPassword`, `AccountSettings` et
  `ConfirmEmailChange`

## Types principaux

`LoginPayload` :

```ts
{
  email: string;
  password: string;
}
```

`RegisterPayload` :

```ts
{
  email: string;
  password: string;
  password_confirm: string;
  first_name: string;
  last_name: string;
}
```

`UpdateProfilePayload` :

```ts
{
  first_name?: string;
  last_name?: string;
  email?: string;
  current_password?: string;
  password?: string;
  password_confirm?: string;
}
```

`ConfirmEmailChangePayload` :

```ts
{
  token: string;
  current_password: string;
}
```

`AuthUser` est volontairement souple. Il accepte plusieurs champs possibles renvoyes par le backend :

- `id`
- `user_id`
- `sub`
- `username`
- `email`
- `first_name`
- `last_name`
- `is_staff`
- `is_superuser`
- `is_admin`
- `is_active`
- `is_two_factor_enabled`
- `role`

## Stockage de session

Le frontend stocke l'access token dans `sessionStorage.access`. Un indicateur
non secret `logged_out` conserve une deconnexion volontaire dans cet onglet,
meme au rechargement si le serveur n'a pas pu etre contacte. Une connexion
reussie supprime cet indicateur.

Le refresh token n'est pas manipule directement par le front. Le code suppose qu'il peut etre envoye automatiquement via cookie grace a `withCredentials: true`.

## Login

La fonction `login(payload)` appelle :

```txt
POST /users/login/
```

Sans 2FA, elle extrait le token depuis `access` ou `access_token`, puis le stocke localement.

Ensuite elle tente de recuperer l'utilisateur courant avec :

```txt
GET /users/
```

Si cet appel echoue, elle utilise les claims contenus dans le JWT.

Si la reponse contient `requires_2fa: true`, aucun access token n'est stocke et
l'utilisateur n'est pas encore connecte. La page conserve uniquement le
`two_factor_token` en memoire et demande un code a six chiffres, puis appelle :

```txt
POST /users/2fa/verify-login/
```

`INVALID_TWO_FACTOR_CODE` garde cet ecran ouvert. `TWO_FACTOR_TOKEN_EXPIRED`
supprime le jeton temporaire et renvoie vers le formulaire email/mot de passe.

## Register

La fonction `register(payload)` appelle :

```txt
POST /users/register/
```

Si le backend renvoie un token, l'utilisateur est connecte automatiquement.

Si aucun token n'est renvoye, la fonction retourne `null`. La page `Signup`
explique que le compte attend une validation administrateur. Le message reste
affiche, sans redirection automatique, avec un bouton « Aller à la connexion ».

## Refresh session

La fonction `refreshAccessToken()` appelle :

```txt
POST /users/token/refresh/
```

Si un nouveau token est renvoye, il est stocke dans `sessionStorage`.

Si le refresh echoue, le token local est supprime et `AuthProvider` est notifie :
`authenticated` passe a `false`, `user` a `null` et `checking` a `false`.
Les refresh simultanes partagent une seule requete ; une reponse tardive ne
peut pas restaurer une session fermee entre-temps.

## AuthProvider

`AuthProvider` expose via contexte :

- `authenticated`
- `checking`
- `user`
- `login`
- `verifyTwoFactorLogin`
- `register`
- `updateProfile`
- `confirmEmailChange`
- `setupTwoFactor`
- `confirmTwoFactor`
- `disableTwoFactor`
- `logout`
- `refreshSession`

Au montage, il initialise la session :

- si un access token existe, il essaye de charger `/users/` ;
- sinon, il tente un refresh token ;
- quand la verification est terminee, `checking` passe a `false`.

L'etat initial est non authentifie jusqu'a cette verification. Une erreur de
profil apres suppression du token ne restaure pas artificiellement l'etat connecte.

## Parametres du compte

La fonction `updateProfile(payload)` appelle :

```txt
PATCH /users/
```

Elle est utilisee depuis `/account/settings` pour :

- modifier le prenom et le nom ;
- demander un changement d'email ;
- modifier le mot de passe.

Apres succes, si le backend renvoie `user`, `AuthProvider` remplace
l'utilisateur local par cette valeur.

### Changement d'email

Depuis les parametres, le front envoie la nouvelle adresse via `PATCH /users/`.
Le backend envoie un email a l'adresse actuelle avec un lien vers :

```txt
/confirm-email-change?token=...
```

La page `ConfirmEmailChange` lit le token dans l'URL, demande le mot de passe
actuel, puis appelle :

```txt
POST /users/email-change/confirm/
```

Payload :

```ts
{
  token: string;
  current_password: string;
}
```

Si la confirmation renvoie `user` et que l'utilisateur est connecte,
`AuthProvider` met a jour le user local. Le token d'acces existant reste
utilisable jusqu'a expiration ; le prochain login devra utiliser le nouvel
email.

### Changement de mot de passe

Le formulaire de mot de passe est separe du formulaire profil et demande
d'abord le mot de passe actuel.

Payload envoye a `PATCH /users/` :

```ts
{
  current_password: string;
  password: string;
  password_confirm: string;
}
```

Apres succes, l'utilisateur reste connecte.

Erreurs metier gerees :

- `EMAIL_ALREADY_EXISTS`
- `CURRENT_PASSWORD_REQUIRED`
- `INVALID_CURRENT_PASSWORD`
- `PASSWORD_FIELDS_REQUIRED`
- `PASSWORD_MISMATCH`
- `WEAK_PASSWORD`

Pour `WEAK_PASSWORD`, le backend peut renvoyer `details`, une liste de messages
affichee sous le champ nouveau mot de passe.

## Double authentification TOTP

L'etat courant vient du champ `is_two_factor_enabled` renvoye par :

```txt
GET /users/
```

Depuis les parametres du compte, l'activation utilise successivement :

```txt
POST /users/2fa/setup/
POST /users/2fa/confirm/
```

Le composant `TwoFactorSettings` transforme directement `provisioning_uri` en
QR code avec `react-qr-code`, affiche egalement `secret`, puis demande le code
TOTP. La desactivation appelle :

```txt
POST /users/2fa/disable/
```

Apres confirmation ou desactivation, `AuthProvider` met a jour localement
`user.is_two_factor_enabled`.

## useAuth

`useAuth()` lit le contexte d'authentification.

Si le hook est utilise hors de `AuthProvider`, il lance une erreur :

```txt
useAuth must be used inside AuthProvider.
```

## Reset Password

La route publique `/reset-password` conserve uniquement le formulaire de demande
par email. Elle appelle `POST /users/password-reset/request/` avec `{ email }`,
via l'instance Axios commune avec `withCredentials: true`, sans `frontend_url`.

Apres succes, le message est toujours : « Si un compte est associé à cet email,
vous recevrez des instructions. » Les erreurs affichent un message generique.

Les nouveaux emails renvoient directement vers une page HTML commune servie
par le backend, qui gere la saisie et la confirmation du nouveau mot de passe.
Le frontend ne traite plus les parametres `uidb64` et `token` et n'appelle plus
l'endpoint de confirmation. La route React reste accessible pour compatibilite
et pour demander un nouveau lien.

## Logout

La fonction `logout()` appelle :

```txt
POST /users/logout/
```

Le token et l'etat React sont supprimes meme si le backend ne repond pas.
L'appel n'envoie aucun access token, afin de fonctionner avec un access expire.
Un refresh deja en cours termine avant l'appel logout pour que le backend
revoque le dernier cookie issu de sa rotation. Sa reponse ne peut pas restaurer
l'access token local. Le refresh automatique reste bloque apres deconnexion
jusqu'a une nouvelle connexion explicite dans cet onglet.
