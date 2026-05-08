---
title: OpenAPI Documentation
---

Pine Connect generates OpenAPI from Fastify route schemas.

```bash
set -a; . ./.env; set +a; pnpm docs:openapi
pnpm build:docs
```

Route schemas live with the API route modules and shared schema helpers under
`apps/api/src/openapi`. Add or update route schemas whenever an endpoint
request, response, status code, security model, or local-only behavior changes.

Generated examples must not contain real tokens, auth codes, cookies, callback
state, deep-link session values, ciphertext, database URLs, Redis URLs, Keycloak
client secrets, provider client secrets, or Swiggy credentials.
