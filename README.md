# Huddle

A casual peer-learning social app for **Knowledge Dates** — post a topic you want to explore, invite others to say **"Count Me In"**, approve matches to unlock real-time chat, and agree on a Knowledge Date together.

## Pages
- **Feed** (`/feed`): Search & filter open Knowledge Date posts and send a casual "Count Me In" intro note.
- **Add Post** (`/add-post`): Create a new Knowledge Date topic with format, tags, availability, and a live card preview.
- **My Posts** (`/my-posts`): Review incoming "Count Me In" requests on your hosted topics (Approve & Open Chat / Pass) and track your outgoing requests.
- **Messages** (`/messages`): Real-time Socket.io chat unlocked after approval, with an interactive **Plan Knowledge Date** proposal & confirmation flow.
- **Profile** (`/profile`): Edit your bio, avatar color, "Happy to Share" & "Curious to Learn" tags, and view confirmed Knowledge Dates.

## Run with Docker + PostgreSQL (Recommended)

```bash
docker compose up --build -d
```

- Web app (Nginx + React): `http://localhost:5173`
- API server (Express + Socket.io): `http://localhost:4000`
- PostgreSQL 16 database: `localhost:5432` (schema auto-created & seeded on first startup)

To stop containers:

```bash
docker compose down
```

## Run Locally (without Docker)

Ensure PostgreSQL is running and configure `DATABASE_URL` (see `.env.example`), then:

```bash
npm run install:all
npm run dev
```

- Demo accounts all use password `password123` (or use the built-in **Switch Persona (Demo)** dropdown in the sidebar).
