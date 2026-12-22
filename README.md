<p align="center">
  
  <h1 align='center'>Gayoe Coffee Shop</h1>
</p>

## About The Project

Authentic Coffee from Aceh

## Built With

![nodejs](https://img.shields.io/badge/nodejs-16-brightgreen)
![expressjs](https://img.shields.io/badge/expressjs-4-lightgrey)
![prisma](https://img.shields.io/badge/prisma-orm-2D3748)
![supabase](https://img.shields.io/badge/supabase-postgresql-3ECF8E)

## ENDPOINT DETAILS

| Endpoint | Methods | Access |
| --- | --- | --- |
| `/api/v1/auth` | `POST`, `DELETE` | Login, logout |
| `/api/v1/auth/refresh` | `POST` | Refresh access and refresh tokens |
| `/api/v1/auth/password-reset/request` | `POST` | Request a reset email |
| `/api/v1/auth/password-reset/confirm` | `POST` | Set a new password |
| `/api/v1/users` | `POST`, `GET` | Public registration; admin user list |
| `/api/v1/users/:id` | `GET`, `PATCH`, `DELETE` | Admin |
| `/api/v1/users/profile`, `/api/v1/users/profile/:id` | `GET`, `PATCH` | Authenticated user; own profile or admin |
| `/api/v1/product` | `GET`, `POST` | Public read; admin create |
| `/api/v1/product/:id` | `GET`, `PUT`, `DELETE` | Public read; admin update/delete |
| `/api/v1/transactions` | `GET`, `POST` | Admin list; authenticated create |
| `/api/v1/transactions/history/:id` | `GET` | Own history or admin |
| `/api/v1/cart` | `POST` | Authenticated user |
| `/api/v1/promos` | `GET`, `POST` | Public read; admin create |
| `/api/v1/promos/:id` | `GET`, `PATCH`, `DELETE` | Public read; admin update/delete |

## Features

1. Authentication system Login,Register with JWT
2. Form input Validation, hash password.
3. Searching and Sorting with Pagination.
4. Page Navigation Handling.

## Installation

1. Download this Project or you can type
   `https://github.com/MoIkrom/Coffee_Gayoe.git`

```sh
https://github.com/MoIkrom/Coffee_Gayoe.git
```

2. Install NPM packages

```sh
$ npm install
```

3. Add .env

```sh
DATABASE_URL="postgresql://postgres:[password]@[host]:5432/postgres?sslmode=require"
SECRET_KEY="Your JWT secret"
SECRET_KEY_REFRESH="Your refresh JWT secret"
ISSUER="Your JWT issuer"
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="Your sending email"
SMTP_PASSWORD="Your email app password"
MAIL_FROM="Coffee Gayoe <your-sending-email>"
FRONTEND_URL="https://your-frontend.example"
REDIS_URL="redis://localhost:6379"
REDIS_USER=""
REDIS_PWD=""
```

4. Generate Prisma and create the Supabase database tables

```sh
npm run prisma:generate
npm run prisma:migrate
# or deploy an existing migration:
npm run prisma:migrate:deploy
```

6. Start App

```sh
   $ npm run dev
```

## Password reset API

Request a reset email:

```http
POST /api/v1/auth/password-reset/request
Content-Type: application/json
```

```json
{ "email": "user@example.com" }
```

Set a new password using the token from the email:

```http
POST /api/v1/auth/password-reset/confirm
Content-Type: application/json
```

```json
{
  "token": "token-from-reset-email",
  "newPassword": "a-new-password",
  "confirmPassword": "a-new-password"
}
```

Reset links expire after 60 minutes and can only be used once. Configure SMTP and
`FRONTEND_URL` for the email flow; the frontend should read the `token` query
parameter from `/reset-password` and submit it to the confirm endpoint.

The API requires Redis for login sessions. Set `REDIS_URL` to a reachable Redis
instance (use `rediss://` for hosted Redis providers requiring TLS). `REDIS_USER`
and `REDIS_PWD` are optional when credentials are already included in the URL.
Login sessions are stored in Redis for the lifetime of the access token; logout
and password reset revoke them.

## Related Project

- Repository Frontend [`here`](https://github.com/MoIkrom/REACT---COFFEE-GAYOE)
- Repository Mobile Apps [`here`](https://github.com/MoIkrom/New-Coffee-Gayoe/tree/master/GayoeApps)
