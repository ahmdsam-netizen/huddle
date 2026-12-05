# Huddle

A casual peer-learning social app for **Knowledge Dates** — post a topic you want to explore, invite others to say **"Count Me In"**, approve matches to unlock real-time chat, and agree on a Knowledge Date together.

## Pages
- **Feed** (`/feed`): Search & filter open Knowledge Date posts and send a casual "Count Me In" intro note.
- **Add Post** (`/add-post`): Create a new Knowledge Date topic with format, tags, availability, and a live card preview.
- **My Posts** (`/my-posts`): Review incoming "Count Me In" requests on your hosted topics (Approve & Open Chat / Pass) and track your outgoing requests.
- **Messages** (`/messages`): Real-time Socket.io chat unlocked after approval, with an interactive **Plan Knowledge Date** proposal & confirmation flow.
- **Profile** (`/profile`): Edit your bio, avatar color, "Happy to Share" & "Curious to Learn" tags, and view confirmed Knowledge Dates.

## Getting Started

```bash
npm run install:all
npm run dev
```

- Client runs on `http://localhost:5173`
- Server runs on `http://localhost:4000` (SQLite database auto-created & seeded at `server/data/huddle.db`)
- Demo accounts all use password `password123` (or use the built-in **Demo Persona Switcher** in the sidebar).
