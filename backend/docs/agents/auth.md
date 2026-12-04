# Authentication

When to read this: before you touch `src/middleware/auth/authenticate.ts`, the
JWT or API-key strategies (`src/middleware/auth/strategies/*`), the auth
services (`src/services/auth/*`), auth cookies (`src/helpers/authCookies.ts`),
token hashing (`src/helpers/crypto.ts`) or the `/api/auth/*` routes, or before
adding a second kind of authenticatable actor. Authorization (roles, tenants)
is in [authorization.md](authorization.md).

## Authentication

Authentication is handled through `src/middleware/auth/authenticate.ts`.

Supported strategies:

- `jwt`
- `api-key`

Active strategies are defined by `AUTH_STRATEGIES`.

### JWT

Implementation:

- `src/middleware/auth/strategies/jwt.ts`

Current payload contract (`src/types/requestTypes.ts`, extends `JwtPayload`, so
it also carries `iat` / `exp`):

```ts
export interface AuthTokenPayload extends JwtPayload {
  data: string; // stable subject identity (the user's email)
  scope?: string; // actor type (see AUTH_SCOPE); optional for legacy tokens
}
```

`data` is the subject (the user email); `scope` is the actor type. The JWT
strategy verifies the token via `verifyAccessToken`, then dispatches on `scope`
(the template wires only the `user` scope) before resolving the identity.

### Token transport (httpOnly cookies)

The browser flow carries both tokens in **httpOnly cookies**, never in the
response body or JS-readable storage:

- `login` / `register` / `refresh` set two cookies via `helpers/authCookies.ts`:
  `token` (the access JWT, `path=/`, ~15 min) and `refresh_token` (the rotating
  refresh token, `path=/api/auth`, 7 days). `logout` clears both.
- the JWT strategy reads the access token from the `token` cookie, falling back
  to `Authorization: Bearer <jwt>` for non-browser clients (tests, mobile, …).
- `refresh` and `logout` read the refresh token from the `refresh_token` cookie
  (no request body); `GET /api/auth/me` returns the current user so the SPA can
  rehydrate its session on boot.
- cookie attributes are env-configurable: `COOKIE_SECURE` (defaults to true in
  production), `COOKIE_SAMESITE` (`lax` by default — adequate CSRF protection for
  the same-origin default deployment; use `none` + `COOKIE_SECURE=true` **and add
  a CSRF token** only for a cross-origin frontend), `COOKIE_DOMAIN`.
- `cookie-parser` is wired in `createApp.ts`; CORS already runs with
  `credentials: true`. Read a cookie with `readCookie(req, name)`
  (`helpers/authCookies.ts`): it returns a string or `undefined`, never the
  `any` Express gives `req.cookies`.

The access + refresh token system itself (short-lived JWT + rotating, hashed
refresh token) is unchanged — cookies are only the transport.

### Tokens (TokenService)

Token lifecycle is centralised in `src/services/auth/tokenService.ts` and is
**actor-agnostic**, so the template supports more than one kind of
authenticatable identity without duplicating auth logic:

- `signAccessToken` / `verifyAccessToken` — stateless helpers (no store) used by
  the JWT strategy; they put `{ data: subject, scope }` in the token
- `TokenService` — issue / rotate / revoke refresh-token pairs on top of an
  injected `RefreshTokenStore`. Its methods take an optional executor so they run
  inside a `withTransaction` callback (registration persists the refresh token in
  the same transaction as the user insert)
- `RefreshTokenStore` — the persistence boundary. `userRefreshTokenStore.ts`
  implements it for the `user` actor against `refresh_tokens`

To add another actor (volunteer, admin, …):

1. add its table + pgtyped refresh-token queries, and an entry in `AUTH_SCOPE`
2. copy `userRefreshTokenStore.ts`, point it at that table, and stamp its scope
3. construct a `TokenService` with the new store for that actor's auth service
4. branch on `claims.scope` in the JWT strategy to resolve the new identity

The `TokenService` class itself is never copied — only the store changes.

### API key

Implementation:

- `src/middleware/auth/strategies/apiKey.ts`

Supported sources:

- header configured by `API_KEY_HEADER`
- `Authorization: ApiKey <key>`

API keys are stored **hashed** (SHA-256) in `user_api_keys.api_key_hash` — the
raw key is hashed (`hashToken`) before the DB lookup and is never persisted in
clear, exactly like refresh/reset tokens. Show the plaintext key to the operator
only once, at generation.

### Request enrichment

The auth middleware may enrich `req` with:

- `req.user`
- `req.user_id`
- `req.email`
- `req.requestId`
- `req.membership` (set by `requireMembership`, see [authorization.md](authorization.md))

Use `authenticate(pool)` when a route must be protected.
