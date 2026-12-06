# Huddle

A casual peer-learning social app for **Knowledge Dates** — post a topic you want to explore, invite others to say **"Count Me In"**, approve matches to unlock real-time chat, and agree on a Knowledge Date together.

## Architecture Design

Huddle is built as a **decoupled, multi-service architecture** backed by a shared PostgreSQL 16 database, with a single API Gateway for REST/WebSocket routing and dedicated services for CRUD mutations, feed ranking, and real-time Socket.io delivery.

### System Context & Service Topology

```mermaid
flowchart TB
    Browser["Web Browser (React 19 + Vite + Tailwind CSS v4)"]

    subgraph Edge["Client Edge (Port 5173)"]
        Proxy["Nginx (Docker) / Vite Dev Server"]
    end

    subgraph Services["Backend Services"]
        Gateway["API Gateway - gateway/ (Port 4000)"]
        Backend["Main CRUD Backend - server/ (Port 4001)"]
        Feed["Feed Engine - feed-engine/ (Port 4002)"]
        Socket["Socket.io Server - socket-server/ (Port 4003)"]
    end

    DB[("PostgreSQL 16 (Port 5432)")]

    Browser -->|"HTTP / WebSocket"| Proxy
    Proxy -->|"/api/*"| Gateway
    Proxy -->|"/socket.io/* (WS Upgrade)"| Socket

    Gateway -->|"GET /api/posts, GET /api/feed*"| Feed
    Gateway -->|"/api/* (Auth, Users, Mutations, Chat)"| Backend
    Gateway -->|"/socket.io/* (Direct Gateway Clients)"| Socket

    Backend -->|"Read / Write (pg Pool)"| DB
    Feed -->|"Read-Only Queries (pg Pool)"| DB

    Backend -->|"POST /internal/emit (x-internal-secret)"| Socket
    Socket -->|"GET /internal/conversations/:id/members/:userId"| Backend
```

> **Note on Edge Routing:** In Docker (`client/nginx.conf`) and local Vite dev (`client/vite.config.ts`), `/api/*` proxies to the API Gateway (`4000`) while `/socket.io/*` upgrades directly to the Socket Server (`4003`). The API Gateway (`4000`) also exposes `/socket.io/*` proxy support for clients configured via `VITE_API_URL` alone.

### Service Responsibilities

| Service | Directory | Port | Tech Stack | Core Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| **Client** | `client/` | `5173` | React 19, React Router 7, TypeScript, Vite 6, Tailwind CSS v4, `socket.io-client` | SPA views, auth/theme contexts, real-time badges & chat UI, Nginx static serving & reverse proxy in Docker. |
| **API Gateway** | `gateway/` | `4000` | Express 5, `http-proxy-middleware`, TypeScript | Single backend entry point routing read-heavy feed requests to `feed-engine`, mutations/auth to `server`, WS to `socket-server`, and aggregating `/api/health`. |
| **Main CRUD Backend** | `server/` | `4001` | Express 5, `pg`, `jsonwebtoken`, `bcryptjs`, TypeScript | Schema initialization & seeding, JWT auth, user profiles/feedback, post lifecycle, request approvals, group chat persistence, date proposals/votes, and internal membership checks. |
| **Feed Engine** | `feed-engine/` | `4002` | Express 5, `pg`, `jsonwebtoken`, TypeScript | Isolated read/ranking service for `GET /api/posts` and `GET /api/feed` with SQL filtering (`status`, `format`, `search`), tag filtering, and personalized scoring (`rankFeedPosts`). |
| **Socket Server** | `socket-server/` | `4003` | Socket.io 4, Express 5, `jsonwebtoken`, TypeScript | Authenticated WebSocket server managing `user:<id>` and `conversation:<id>` rooms, verifying room access against `server/`, and broadcasting events pushed via `/internal/emit`. |
| **Database** | Docker service | `5432` | PostgreSQL 16 (`postgres:16-alpine`) | Persistent relational + JSONB store shared by `server` (read/write) and `feed-engine` (read). |

### Key Application Flows

#### 1. Personalized Feed Ranking (`feed-engine/`)
1. `GET /api/posts` or `GET /api/feed` hits the API Gateway and routes to `feed-engine`.
2. `optionalAuth` decodes the JWT (if present) and loads the viewer's `can_share`, `want_to_learn`, and `location`.
3. PostgreSQL returns matching posts joined with author metadata, request counts, and group conversation IDs.
4. `rankFeedPosts` scores candidates (when `sort=recommended`):
   - **Recency decay:** `100 / (1 + ageHours / 24)` so fresh posts surface near the top.
   - **Tag affinity:** `+12` per tag matching viewer's `want_to_learn`, `+6` per tag matching `can_share`.
   - **Location match:** `+8` for `in-person` posts matching the viewer's `location`.
   - **Seat availability:** `+5` if seats remain (`max_members - (approved_count + 1) > 0`), `-20` when full.

#### 2. Real-Time Event & Chat Flow

Because mutations occur in `server/` while WebSocket connections live in `socket-server/`, real-time updates follow an **internal push-after-commit** pattern (failures are logged rather than rolling back database writes):

```mermaid
sequenceDiagram
    participant C as Client (React)
    participant G as API Gateway (:4000)
    participant B as CRUD Backend (:4001)
    participant DB as PostgreSQL (:5432)
    participant S as Socket Server (:4003)

    Note over C,S: Connection Setup
    C->>S: WS Handshake (auth.token = JWT)
    S-->>C: Verified -> auto-join room "user:{userId}"
    C->>S: emit "conversation:join" (conversationId)
    S->>B: GET /internal/conversations/{id}/members/{userId}
    B->>DB: Query conversation_members
    B-->>S: { isMember: true }
    S-->>C: Join room "conversation:{id}"

    Note over C,S: Mutation & Broadcast (e.g., Send Message / Approve Request)
    C->>G: POST /api/conversations/{id}/messages
    G->>B: Proxy request
    B->>DB: INSERT INTO messages
    DB-->>B: Committed message row
    B-->>G: 201 Created { message }
    G-->>C: 201 Created { message }
    B-)S: POST /internal/emit (x-internal-secret)
    S-)C: Emit "message:new" to conversation:{id}
    S-)C: Emit "notification:message" to user:{memberId}
```

### Database Schema (`server/src/db.ts`)

Schema creation and idempotent migrations run automatically on `server/` startup (`initDb` + `seedIfEmpty`).

```mermaid
erDiagram
    users ||--o{ posts : "authors"
    users ||--o{ huddle_requests : "submits"
    users ||--o{ conversations : "hosts"
    users ||--o{ conversation_members : "participates"
    users ||--o{ messages : "sends"
    users ||--o{ knowledge_dates : "proposes"
    users ||--o{ knowledge_date_votes : "casts"
    users ||--o{ huddle_feedback : "receives / writes"

    posts ||--o{ huddle_requests : "receives"
    posts ||--o| conversations : "unlocks group chat"
    posts ||--o{ knowledge_dates : "schedules"
    posts ||--o{ huddle_feedback : "context"

    conversations ||--o{ conversation_members : "has members"
    conversations ||--o{ messages : "contains"
    conversations ||--o{ knowledge_dates : "tracks proposals"

    knowledge_dates ||--o{ knowledge_date_votes : "collects votes"

    users {
        serial id PK
        text name
        text email UK
        text password_hash
        jsonb can_share
        jsonb want_to_learn
        jsonb work_experience
        jsonb education
        jsonb achievements
    }
    posts {
        serial id PK
        int author_id FK
        text title
        jsonb tags
        text format "in-person | virtual | either"
        int max_members "2..6"
        text status "open | matched | closed"
    }
    huddle_requests {
        serial id PK
        int post_id FK
        int requester_id FK
        text status "pending | approved | passed"
    }
    conversations {
        serial id PK
        int post_id UK,FK
        int host_id FK
    }
    conversation_members {
        serial id PK
        int conversation_id FK
        int user_id FK
        text role "host | member"
        int joined_message_id
        int last_read_message_id
    }
    messages {
        serial id PK
        int conversation_id FK
        int sender_id FK
        text type "text | date_proposal | system"
        jsonb metadata
    }
    knowledge_dates {
        serial id PK
        int conversation_id FK
        int post_id FK
        int proposer_id FK
        text status "proposed | confirmed | declined | cancelled"
    }
    knowledge_date_votes {
        serial id PK
        int date_id FK
        int user_id FK
        text vote "up | down"
    }
    huddle_feedback {
        serial id PK
        int recipient_id FK
        int reviewer_id FK
        int post_id FK
        int rating "1..5"
    }
```

### Security & Authentication
- **Password Hashing:** `bcryptjs` hashes stored in `users.password_hash`.
- **Stateless JWT Auth:** `server/` issues JWTs signed with `JWT_SECRET`; `server/`, `feed-engine/`, and `socket-server/` independently verify the token via `Authorization: Bearer <token>` or Socket.io `handshake.auth.token`.
- **Service-to-Service Auth:** Internal endpoints (`POST /internal/emit` on `socket-server/` and `GET /internal/conversations/:conversationId/members/:userId` on `server/`) require the shared `x-internal-secret` header (`INTERNAL_SERVICE_SECRET`).
- **Room Access Control:** `socket-server/` verifies `conversation_members` membership via `server/` before allowing any socket to join `conversation:<id>`.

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
- API Gateway: `http://localhost:4000`
- Main Backend (CRUD): `http://localhost:4001`
- Feed Engine: `http://localhost:4002`
- Socket.io Server: `http://localhost:4003`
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
