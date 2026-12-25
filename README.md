# Coffee Gayoe Backend

REST API for the Coffee Gayoe application. It uses Express, Prisma, Supabase
PostgreSQL, and Redis for authenticated sessions.

## Features

- User registration and JWT-based login, refresh, and logout
- Redis-backed sessions and one-time password-reset links
- Product, promotion, cart, and transaction endpoints
- Role-based access for administrators
- Product search, filtering, sorting, and pagination
- Cloudinary image storage for deployed uploads; local uploads remain available
  during development

## Source structure

- `src/config` contains database, Redis, and upload configuration.
- `src/routes` defines API endpoints and mounts them from `index.js`.
- `src/controllers` handles HTTP requests; `src/repositories` contains data
  access.
- `src/middlewares` contains authentication and role checks.
- `src/services` contains integrations such as Midtrans and image storage;
  `src/utils` contains shared helpers.
- `prisma`, `scripts`, and `tests` hold database schema/migrations, maintenance
  commands, and automated checks.

## Requirements

- Node.js 18.18 or later
- npm
- A PostgreSQL database (Supabase is supported)
- A reachable Redis instance

SMTP credentials and a frontend URL are needed to send password-reset emails.

## Getting started

Clone the repository and install dependencies:

```sh
git clone https://github.com/MoIkrom/Coffee-Gayoe.git
cd Coffee-Gayoe
npm ci
```

Create a local environment file:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env`.

Set the following values in `.env`:

| Variable             | Required           | Description                                                                                                                                             |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | Yes                | PostgreSQL connection string beginning with `postgresql://` or `postgres://`. Use a Supabase direct or session-pooler connection for Prisma migrations. |
| `SECRET_KEY`         | Yes                | Secret used to sign access tokens.                                                                                                                      |
| `SECRET_KEY_REFRESH` | Yes                | Separate secret used to sign refresh tokens.                                                                                                            |
| `ISSUER`             | Yes                | JWT issuer value; keep it consistent between runs.                                                                                                      |
| `REDIS_URL`          | Yes                | Redis URL, for example `redis://localhost:6379`. Use `rediss://` for TLS-enabled Redis.                                                                 |
| `REDIS_USER`         | No                 | Redis username, if required by your provider.                                                                                                           |
| `REDIS_PWD`          | No                 | Redis password, if required by your provider.                                                                                                           |
| `PORT`               | No                 | HTTP port; defaults to `8080`.                                                                                                                          |
| `SMTP_HOST`          | For password reset | SMTP server hostname.                                                                                                                                   |
| `SMTP_PORT`          | For password reset | SMTP port; `465` uses TLS, other configured ports use STARTTLS as negotiated by Nodemailer.                                                             |
| `SMTP_USER`          | For password reset | SMTP account username.                                                                                                                                  |
| `SMTP_PASSWORD`      | For password reset | SMTP password or provider app password.                                                                                                                 |
| `MAIL_FROM`          | For password reset | Sender address, for example `Coffee Gayoe <noreply@example.com>`.                                                                                       |
| `FRONTEND_URL`       | For password reset | Frontend origin used to create the `/reset-password?token=...` link.                                                                                    |
| `CLOUDINARY_NAME`    | For Vercel uploads | Cloudinary cloud name.                                                                                                                                  |
| `CLOUDINARY_KEY`     | For Vercel uploads | Cloudinary API key.                                                                                                                                     |
| `CLOUDINARY_SECRET`  | For Vercel uploads | Cloudinary API secret.                                                                                                                                  |

Generate separate JWT secrets instead of using example values:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Run the command twice and use each result for a different secret. Never commit
`.env` or share its contents.

Generate Prisma Client and apply database migrations:

```sh
npm run prisma:generate
npm run prisma:migrate
```

`prisma:migrate` is for development and may prompt to create a migration. To
apply migrations that already exist in `prisma/migrations` (such as in
deployment), use:

```sh
npm run prisma:migrate:deploy
```

Start the API:

```sh
npm run dev
```

For a regular start without the development watcher, use `npm start`. The API
defaults to `http://localhost:8080`; set `PORT` to change it. Startup requires a
valid database configuration and a reachable Redis server.

### Deploying to Vercel

The included `vercel.json` routes requests to the Express handler exported by
`index.js`. After deploying, opening the project root (`/`) returns
`Welcome to Coffee Gayoe API`. Configure the required environment variables in
Vercel Project Settings rather than uploading or committing `.env`. The welcome
route does not need a database or Redis connection; API routes that use them do.
Prisma Client is generated from `prisma/schema.prisma` during dependency
installation. Redeploy after schema changes so the deployed client includes
the current model fields.
Configure `CLOUDINARY_NAME`, `CLOUDINARY_KEY`, and `CLOUDINARY_SECRET` in the
backend project's Vercel environment settings for image uploads. Vercel's
serverless filesystem is read-only, so uploaded images are stored in Cloudinary
and their secure URLs are saved in the database.
Before deploying backend code that changes the Prisma schema, apply committed
migrations to the configured production database with
`npm run prisma:migrate:deploy`.

Useful commands:

| Command                  | Purpose                                 |
| ------------------------ | --------------------------------------- |
| `npm run prisma:studio`  | Open Prisma Studio.                     |
| `npm run lint`           | Lint source and route tests.            |
| `npm run test:routes`    | Run router and HTTP smoke tests.        |
| `npm run seed:aceh-menu` | Add missing Acehnese sample menu items. |

### Adding the Aceh sample menu

After configuring a development database and applying the Prisma schema, run:

```sh
npm run seed:aceh-menu
```

The script adds five items to each existing category (`Drink`, `Food`, and
`add-on`). It skips matching items already in the database and does not update
or delete products. It leaves product images empty so an administrator can
upload the correct images from the product manager. Run it only when the
configured `DATABASE_URL` points to the database you intend to seed.

## Authentication

Register a standard user:

```http
POST /api/v1/users
Content-Type: application/json
```

```json
{
  "username": "Coffee Customer",
  "email": "customer@example.com",
  "password": "choose-a-password",
  "confirmPassword": "choose-a-password",
  "firstname": "Coffee",
  "lastname": "Customer"
}
```

The profile fields are optional. Public registration always creates a regular
user; it cannot grant an administrator role.

Log in:

```http
POST /api/v1/auth
Content-Type: application/json
```

```json
{
  "email": "customer@example.com",
  "password": "choose-a-password"
}
```

The response contains an access token and a refresh token. Send the access token
in the `x-access-token` header for authenticated endpoints:

```http
x-access-token: <access-token>
```

Refresh tokens using `POST /api/v1/auth/refresh` with
`{"refreshToken":"<refresh-token>"}`. Log out using `DELETE /api/v1/auth` with
the access-token header. Refresh rotates the session; use the newly returned
tokens.

### Creating an administrator

Set `SUPER_ADMIN_USERNAME` and `SUPER_ADMIN_EMAIL` in `.env`, then run:

```sh
npm run admin:create
```

Optionally set `SUPER_ADMIN_PASSWORD` before running the script. If omitted,
the script generates and prints a one-time initial password. Save it securely.
The script will not overwrite an existing account.

After signing in as an administrator, create additional administrators through
the admin tools in the web app. This uses `POST /api/v1/users/admins` with the
access token in the `x-access-token` header. The API only accepts this request
from an authenticated administrator; public registration always creates a
regular user.

### Midtrans payments and reports

Set `SERVER_KEY_MIDTRANS` and `MIDTRANS_IS_PRODUCTION` in the backend
environment. `FRONTEND_URL` should be the frontend origin; it is used for
password-reset links and Midtrans return callbacks. Checkout can still create a
hosted payment link if this optional callback URL is not set. Keep the Midtrans
server key private; do not put it in the frontend environment. Use
`MIDTRANS_IS_PRODUCTION=false` with sandbox credentials while testing. In the
Midtrans dashboard, configure the payment notification URL as
`https://<your-api-host>/api/v1/transactions/midtrans/notification`.

Checkout creates a pending order and returns a hosted Midtrans payment link.
Every transaction is stored with its user, UUID `orderId`, item quantities,
and price snapshots. The same UUID is sent to Midtrans as the order ID and is
included in checkout and transaction history responses. Existing numeric
Midtrans order IDs are retained for in-flight payments during migration.
User deletion is blocked while transaction history exists, so financial records
are not deleted by the user cleanup endpoint.
The frontend should use the checkout response's `orderId` (or the `order_id`
query parameter on the payment return page) to request
`GET /api/v1/transactions/{orderId}/status` with the user's access token.
Valid signed Midtrans notifications update the stored payment status directly
from the notification and return HTTP 200; invalid signatures are rejected.
For sandbox notifications, Vercel must use the sandbox `SERVER_KEY_MIDTRANS`
and `MIDTRANS_IS_PRODUCTION=false`. Admin reports only count confirmed paid
orders. The report endpoint is `GET /api/v1/transactions/reports` and requires
`from`, `to` (exclusive end), `bucket` (`hour`, `day`, or `month`), and
`timezone` query parameters, plus an admin access token.

## API endpoints

All API routes use the `/api/v1` prefix. `Public` means no login is needed;
`User` means a valid access token is required; `Admin` means an authenticated
administrator is required.

| Endpoint                              | Methods                  | Access                                                       |
| ------------------------------------- | ------------------------ | ------------------------------------------------------------ |
| `/auth`                               | `POST`, `DELETE`         | Public login; logout requires `User`                         |
| `/auth/refresh`                       | `POST`                   | Refresh token in request body                                |
| `/auth/password-reset/request`        | `POST`                   | Public                                                       |
| `/auth/password-reset/confirm`        | `POST`                   | Public                                                       |
| `/users`                              | `POST`, `GET`            | Public registration; `Admin` user listing                    |
| `/users/admins`                       | `POST`                   | `Admin` create administrator                                 |
| `/users/profile`                      | `GET`                    | `User`                                                       |
| `/users/profile/:id`                  | `PATCH`                  | `User`; own profile or `Admin`                               |
| `/users/:id`                          | `GET`, `PATCH`, `DELETE` | `Admin`                                                      |
| `/product`                            | `GET`, `POST`            | Public read; `Admin` create                                  |
| `/product/:id`                        | `GET`, `PUT`, `DELETE`   | Public read; `Admin` update/delete                           |
| `/transactions`                       | `GET`, `POST`            | `Admin` list; `User` create                                  |
| `/transactions/reports`               | `GET`                    | `Admin` paid-sales report                                    |
| `/transactions/midtrans/notification` | `POST`                   | Midtrans signed notification                                 |
| `/transactions/:id/status`            | `GET`                    | Order owner or `Admin`; accepts numeric ID or UUID `orderId` |
| `/transactions/history/:id`           | `GET`                    | Own history or `Admin`                                       |
| `/cart`                               | `POST`                   | `User`                                                       |
| `/promos`                             | `GET`, `POST`            | Public read; `Admin` create                                  |
| `/promos/:id`                         | `GET`, `PATCH`, `DELETE` | Public read; `Admin` update/delete                           |

Product, user, and transaction list endpoints accept `page` and `limit` query
parameters (default page `1`, default limit `20`, maximum limit `100`). Product
listing also accepts `search`, `category`, `sortField`, and `sortOrder` (`asc`
or `desc`).

Product create/update and profile image requests use `multipart/form-data` with
an `image` file. Images may be JPG, JPEG, PNG, or WebP and are limited to 5 MB.
In Vercel deployments, the API returns Cloudinary secure URLs. Local development
without Cloudinary credentials stores files under `/images`.

Transaction creation accepts product IDs and quantities; the API calculates
prices from the database:

```json
{
  "items": [{ "product_id": 1, "quantity": 2 }]
}
```

Cart creation accepts `product_id`, `qty`, and optional `size` and `delivery`
fields.

## Password reset

Request a reset email:

```http
POST /api/v1/auth/password-reset/request
Content-Type: application/json
```

```json
{ "email": "customer@example.com" }
```

The email link opens the frontend path `/reset-password?token=...`. Submit the
token and new password to confirm:

```http
POST /api/v1/auth/password-reset/confirm
Content-Type: application/json
```

```json
{
  "token": "<token-from-email>",
  "newPassword": "a-new-password",
  "confirmPassword": "a-new-password"
}
```

Passwords must contain at least 8 characters. Reset tokens expire after 60
minutes and can only be used once. A successful reset invalidates existing
sessions.

## Response format

Most API responses use this JSON shape:

```json
{
  "status": 200,
  "msg": "Success",
  "data": {}
}
```

Paginated responses additionally include page, limit, total-page, and
total-record details in `pagination`. Errors include an HTTP status and message.

## Related projects

- [Coffee Gayoe frontend](https://github.com/MoIkrom/REACT---COFFEE-GAYOE)
- [Coffee Gayoe mobile app](https://github.com/MoIkrom/New-Coffee-Gayoe/tree/master/GayoeApps)
