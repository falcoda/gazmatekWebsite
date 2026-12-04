# Gazmatek webshop (Medusa)

Medusa v2 server, admin dashboard and worker behind the shop pages of the
site (`frontend/src/pages/Shop`). Custom code:

| Path                              | What                                                                 |
| --------------------------------- | -------------------------------------------------------------------- |
| `src/modules/mollie`              | Mollie payment provider (official `mollie-api-typescript` SDK)       |
| `src/modules/digital-product`     | downloadable files: private bucket, download grants, signed URLs     |
| `src/modules/smtp-notification`   | email channel over SMTP (`MAILER_SMTP_*`)                            |
| `src/links/digital-asset-variant` | a product variant sells at most one digital file                     |
| `src/subscribers/order-placed`    | on each order: download grants + confirmation email (FR/EN)          |
| `src/api/downloads/[token]`       | emailed download link, redirects to a short-lived signed URL         |
| `src/api/store/orders/[id]/digital-downloads` | download links for the confirmation page                 |
| `src/api/admin/digital-assets`    | admin upload/removal of files, used by `src/admin/widgets`           |
| `src/scripts/seed.ts`             | first setup: EUR region, Mollie, shipping zones, pickup, demo products |

## Local development

```bash
# 1. Infrastructure from the docker stack (PostgreSQL, Redis, MinIO, Mailpit)
cd ../docker && docker compose up -d db redis minio minio-init mailpit shop-db-init

# 2. The shop itself
cd ../shop
cp .env.example .env        # then set MOLLIE_API_KEY to your test_ key
npm install
npm run db:migrate
npm run seed                # once: prints the storefront publishable key
npx medusa user -e admin@gazmatek.local -p local-dev-admin-password
npm run dev                 # http://localhost:9000 (PORT in .env)
```

Local admin account (development only, never on a shared or production
database):

| URL                         | Email                  | Password                   |
| --------------------------- | ---------------------- | -------------------------- |
| http://localhost:9000/app   | `admin@gazmatek.local` | `local-dev-admin-password` |

Put the publishable key printed by the seed in `frontend/.env`
(`VITE_MEDUSA_PUBLISHABLE_KEY`), then `npm run dev` in `frontend/`. Emails
sent by the shop land in Mailpit: http://localhost:8025.

Mollie test payments: on the Mollie test checkout, pick a method then the
status to simulate (Paid, Failed, Canceled...). Locally the webhook is off
(`MOLLIE_WEBHOOK_URL` empty, Mollie cannot reach localhost): the storefront
return page completes the order instead.

## Products

- English copy: product metadata `title_en` and `description_en` (the admin
  fields hold the French text).
- Digital product: no shipping profile, inventory not managed, metadata
  `digital: true` (storefront hint), and its file attached in the
  "Digital files" card of the product page.

## Docker and production

See [docker/README.md](../docker/README.md): the image (`Dockerfile`) runs as
`shop` (API + admin), `shop-worker` and `shop-migrate`.
