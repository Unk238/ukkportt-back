# ukkportt-back

Backend API for the FutureFrame portfolio project.

## What it includes

- `GET /api/health`
- `GET /api/profile`
- `GET /api/projects`
- `GET /api/workflow`
- `POST /api/contact`
- `POST /api/chat`
- `POST /chat`

## Local run

1. Copy `.env.example` to `.env`
2. Add your real `OPENROUTER_API_KEY`
3. Run:

```bash
npm install
npm run dev
```

## Render

Use these values:

- Build Command: `npm ci`
- Start Command: `npm run start:api`

Environment variables:

```env
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=your_real_key
OPENROUTER_MODEL=openai/gpt-3.5-turbo
APP_ORIGIN=https://your-frontend-url
DB_CLIENT=json
```

Set `DB_CLIENT=postgres` only after filling all PostgreSQL variables.
