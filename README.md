<div align="center">

# Burnenv

**Zero-knowledge, burn-on-read secret sharing. The server never sees your plaintext, and a secret can be read exactly once.**

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-5.1-092E20?logo=django&logoColor=white)
![DRF](https://img.shields.io/badge/DRF-REST_API-A30000)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Vercel](https://img.shields.io/badge/Frontend-Vercel-000000?logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Backend-Render-46E3B7?logo=render&logoColor=white)

[**Live App (Vercel)**](https://burnenv.vercel.app/) · [**API Endpoint (Render)**](https://burnenv-api.onrender.com/api/secrets)

</div>

---

## Overview

Burnenv lets you share passwords, API keys, and `.env` snippets through a link that **self-destructs after a single read**.

Encryption happens in the browser with the Web Crypto API. The decryption key lives only in the URL `#fragment`, which browsers never transmit over HTTP, so the backend stores ciphertext it cannot decrypt. Even a full database compromise reveals nothing usable.

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img width="594" height="443" alt="image" src="https://github.com/user-attachments/assets/abcbe016-6fde-42b1-88b8-ab4d74ddfbf4" />
<br />
      <sub><b>Create Secret</b><br />Encrypt locally, set expiry and an optional passphrase.</sub>
    </td>
    <td align="center" width="50%">
      <img width="539" height="416" alt="image" src="https://github.com/user-attachments/assets/e15f0300-64bf-4ad6-a47b-aa09b5284273" /><br />
      <sub><b>Shareable Link</b><br />One-time URL with the key in the <code>#fragment</code>.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img width="474" height="367" alt="image" src="https://github.com/user-attachments/assets/dabe1f4e-8972-498c-b388-216b17615559" />
<br />
      <sub><b>Password Gate</b><br />Passphrase verified server-side with Argon2id.</sub>
    </td>
    <td align="center" width="50%">
      <img width="577" height="364" alt="image" src="https://github.com/user-attachments/assets/0f4af12d-80bc-43a8-ac21-9c4b7a9064cf" />
<br />
      <sub><b>Burned Secret</b><br />Record deleted after the single allowed read.</sub>
    </td>
  </tr>
</table>

## Architecture & Zero-Knowledge Boundary

```text
 SENDER BROWSER                         BURNENV API (Django/DRF)                PostgreSQL
 ──────────────                         ────────────────────────                ──────────
 1. Generate random 256-bit key
 2. AES-GCM encrypt(plaintext, key, iv)      ▲  ZERO-KNOWLEDGE BOUNDARY
    (Web Crypto: crypto.subtle)              │  The server only ever sees
 3. POST ciphertext + iv + expiry ─────────► │  ciphertext. The key never
    [+ passphrase]                           │  crosses this line.
                                        4. Argon2id-hash passphrase (if set)
                                        5. Fernet-encrypt ciphertext ─────────► INSERT (id, fernet_blob,
                                           (second layer, at rest)                    argon2id_hash, expires_at)
 6. Receive secret id  ◄───────────────────  returns { id }
 7. Build share link:
    https://app/s/<id>#<base64url-key>
                                  └── #fragment is NEVER sent in HTTP requests,
                                      logs, proxies, or Referer headers

 ─────────────────────────────  RECIPIENT OPENS LINK  ─────────────────────────────

 RECIPIENT BROWSER                      BURNENV API                             PostgreSQL
 ─────────────────                      ───────────                             ──────────
 8. Page loads, reads #key locally
 9. GET /secrets/<id>/  ──────────────► Metadata only: { exists, expired,
    (bot-safe, non-destructive)         requires_password }. Never burns.
    ◄──────────────────────────────────  Link-preview crawlers (Slack, Teams,
                                         iMessage) can unfurl safely.
10. [If protected] user enters passphrase
11. POST /secrets/<id>/burn/ ─────────► BEGIN;
    { passphrase? }                       SELECT ... FOR UPDATE ◄────────────── row lock
                                          verify Argon2id hash
                                          Fernet-decrypt blob
                                          DELETE row ───────────────────────► row gone
                                        COMMIT;   (atomic: exactly one winner)
    ◄──────────────────────────────────  returns { ciphertext, iv }
12. AES-GCM decrypt(ciphertext, key)
    in the browser → plaintext shown once
13. Any later request → 404 "Burned"
```

## Core Engineering & Security Highlights

- **Client-side end-to-end encryption.** Secrets are encrypted in the browser with AES-GCM (256-bit) via `crypto.subtle`. The key is generated client-side and travels only in the URL `#fragment`, so the server is cryptographically blind to content.
- **Defense-in-depth at rest.** Stored data is double-encrypted: the client's AES-GCM ciphertext is wrapped in a server-side Fernet layer (AES-128-CBC + HMAC-SHA256 from the `cryptography` library). Compromising the database alone is not enough, and the Fernet key alone still leaves AES-GCM ciphertext.
- **Row-level concurrency locking.** The burn endpoint runs inside a transaction using `SELECT ... FOR UPDATE` followed by deletion. If two recipients race for the same link, exactly one wins and the other receives a 404, so **no double reads**.
- **Link-preview bot protection.** Chat apps and email scanners pre-fetch URLs. Burnenv splits the flow into a read-only **GET** metadata check and a state-changing **POST** burn that only fires on explicit user action, so unfurlers cannot accidentally destroy a secret.
- **Argon2id passphrase verification.** Optional passphrases are hashed with Argon2id, a memory-hard, GPU-resistant, OWASP-recommended algorithm. They are never stored or logged in plaintext.
- **Anti-cache and zero-referrer middleware.** Custom Django middleware sets `Cache-Control: no-store`, `Pragma: no-cache`, and `Referrer-Policy: no-referrer` (plus hardening headers) so intermediaries and browsers never retain or leak secret-bearing responses.

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React, Vite, Tailwind CSS, Web Crypto API (`crypto.subtle`, AES-GCM 256-bit), Nginx |
| **Frontend Hosting** | Vercel (`vercel.json`) |
| **Backend** | Python 3.12, Django 5.1, Django REST Framework, Gunicorn |
| **Cryptography** | Web Crypto AES-GCM (client), Fernet via `cryptography` (at rest), Argon2id (passphrases) |
| **Database** | PostgreSQL 16 (Supabase in production), in-memory SQLite for unit tests |
| **Backend Hosting** | Render (`Procfile`) |
| **DevOps** | Docker, Docker Compose (with automated purger container) |

## Quick Start (Docker Compose)

Requires [Docker](https://docs.docker.com/get-docker/) with Compose v2.

```bash
git clone https://github.com/<your-username>/burnenv.git
cd burnenv

# Create your backend environment file (see variables below)
cp backend/.env.example backend/.env

docker compose up --build -d
```

Then open the frontend at `http://localhost:3000` (or the port mapped in `docker-compose.yml`). The API is served at `http://localhost:8000/api/secrets`.

```bash
docker compose logs -f     # tail logs
docker compose down        # stop everything
```

## Local Development Setup

### Backend (Django)

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Create `backend/.env`:

```ini
DJANGO_SECRET_KEY=change-me
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/burnenv
FERNET_KEY=<generate-with-command-below>
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

Generate a Fernet key:

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Run migrations and start the server:

```bash
python manage.py migrate
python manage.py runserver 8000
```

### Frontend (React + Vite)

```bash
cd frontend
npm install
echo "VITE_API_URL=http://localhost:8000/api/secrets" > .env.local
npm run dev
```

The app is available at `http://localhost:5173`.

## Testing

The test suite runs against an in-memory SQLite database, so no external services are needed.

```bash
cd backend
python manage.py test vault -v 2
```

## Automated Expiry Cleanup

Expired secrets are purged so stale ciphertext never lingers. Three options are provided.

**1. Management command (manual or cron)**

```bash
python manage.py purge_expired
```

**2. Docker purger container.** Docker Compose runs a dedicated purger service that executes the command on a loop:

```yaml
purger:
  build: ./backend
  command: sh -c "while true; do python manage.py purge_expired; sleep 300; done"
  env_file: ./backend/.env
  depends_on:
    - db
  restart: unless-stopped
```

**3. PostgreSQL `pg_cron` (e.g. Supabase in production).** Enable the `pg_cron` extension, then schedule a purge every 5 minutes:

```sql
select cron.schedule(
  'burnenv-purge-expired',
  '*/5 * * * *',
  $$ DELETE FROM vault_secret WHERE expires_at < now(); $$
);
```

> Adjust the table name (`vault_secret`) to match your Django model's `db_table`.

## License

Released under the [MIT License](LICENSE).
