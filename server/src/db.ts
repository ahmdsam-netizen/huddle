import pg, { type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import type {
  AchievementItem,
  EducationItem,
  Post,
  PostFormat,
  PostInteractionType,
  PostStatus,
  User,
  WorkItem,
} from "./types.js";

const { Pool } = pg;

const connectionString =
  process.env.DATABASE_URL ||
  `postgresql://${process.env.PGUSER || "huddle"}:${process.env.PGPASSWORD || "huddle_secret"}@${
    process.env.PGHOST || "localhost"
  }:${process.env.PGPORT || 5432}/${process.env.PGDATABASE || "huddle"}`;

const pool = new Pool({
  connectionString,
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function initDb(retries = 12, delayMs = 2000): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query("SELECT 1");
      break;
    } catch (err) {
      if (attempt === retries) throw err;
      console.log(`Waiting for PostgreSQL (${attempt}/${retries})...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      avatar_color TEXT NOT NULL DEFAULT '#E07A5F',
      headline TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      can_share JSONB NOT NULL DEFAULT '[]'::jsonb,
      want_to_learn JSONB NOT NULL DEFAULT '[]'::jsonb,
      preferred_languages JSONB NOT NULL DEFAULT '[]'::jsonb,
      work_experience JSONB NOT NULL DEFAULT '[]'::jsonb,
      education JSONB NOT NULL DEFAULT '[]'::jsonb,
      achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
      location TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS posts (
      id SERIAL PRIMARY KEY,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      tags JSONB NOT NULL DEFAULT '[]'::jsonb,
      format TEXT NOT NULL DEFAULT 'either' CHECK (format IN ('in-person', 'virtual', 'either')),
      interaction_type TEXT NOT NULL DEFAULT 'learn' CHECK (interaction_type IN ('learn', 'teach', 'debate', 'ask')),
      location_or_link TEXT NOT NULL DEFAULT '',
      availability TEXT NOT NULL DEFAULT '',
      max_members INTEGER NOT NULL DEFAULT 6 CHECK (max_members >= 2 AND max_members <= 6),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'closed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS huddle_requests (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'passed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (post_id, requester_id)
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL UNIQUE REFERENCES posts(id) ON DELETE CASCADE,
      host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS conversation_members (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('host', 'member')),
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      joined_message_id INTEGER NOT NULL DEFAULT 0,
      last_read_message_id INTEGER NOT NULL DEFAULT 0,
      UNIQUE (conversation_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      content TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'date_proposal', 'system')),
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS knowledge_dates (
      id SERIAL PRIMARY KEY,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      proposer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scheduled_at TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'virtual' CHECK (format IN ('in-person', 'virtual')),
      place_or_link TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'declined', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS knowledge_date_votes (
      id SERIAL PRIMARY KEY,
      date_id INTEGER NOT NULL REFERENCES knowledge_dates(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      vote TEXT NOT NULL CHECK (vote IN ('up', 'down')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (date_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS huddle_feedback (
      id SERIAL PRIMARY KEY,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reviewer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      highlight_tag TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS huddle_interests (
      id SERIAL PRIMARY KEY,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      preference TEXT NOT NULL CHECK (preference IN ('interesting', 'not_interesting')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (post_id, user_id)
    );
  `);

  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS work_experience JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS education JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS achievements JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_languages JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE conversation_members ADD COLUMN IF NOT EXISTS joined_message_id INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE conversation_members ADD COLUMN IF NOT EXISTS last_read_message_id INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS max_members INTEGER NOT NULL DEFAULT 6;
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS interaction_type TEXT NOT NULL DEFAULT 'learn';
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'posts_interaction_type_check'
      ) THEN
        ALTER TABLE posts
          ADD CONSTRAINT posts_interaction_type_check
          CHECK (interaction_type IN ('learn', 'teach', 'debate', 'ask'));
      END IF;
    END $$;
    UPDATE knowledge_dates SET status = 'confirmed', updated_at = NOW() WHERE status = 'proposed';
  `);

  // Graceful migration if an older 1-on-1 conversations table (with guest_id) exists
  const { rows: oldCol } = await pool.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_name = 'conversations' AND column_name = 'guest_id'
  `);

  if (oldCol.length > 0) {
    await withTransaction(async (client) => {
      const { rows: oldConvos } = await client.query<{
        id: number;
        post_id: number;
        host_id: number;
        guest_id: number;
      }>("SELECT id, post_id, host_id, guest_id FROM conversations ORDER BY id ASC");

      const canonicalByPost = new Map<number, number>();
      for (const c of oldConvos) {
        let canonicalId = canonicalByPost.get(c.post_id);
        if (!canonicalId) {
          canonicalId = c.id;
          canonicalByPost.set(c.post_id, canonicalId);
        } else {
          await client.query("UPDATE messages SET conversation_id = $1 WHERE conversation_id = $2", [
            canonicalId,
            c.id,
          ]);
          await client.query(
            "UPDATE knowledge_dates SET conversation_id = $1 WHERE conversation_id = $2",
            [canonicalId, c.id]
          );
          await client.query("DELETE FROM conversations WHERE id = $1", [c.id]);
        }

        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role)
           VALUES ($1, $2, 'host')
           ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [canonicalId, c.host_id]
        );
        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role)
           VALUES ($1, $2, 'member')
           ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [canonicalId, c.guest_id]
        );
      }

      await client.query("ALTER TABLE conversations DROP COLUMN IF EXISTS request_id");
      await client.query("ALTER TABLE conversations DROP COLUMN IF EXISTS guest_id");
      await client.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'conversations_post_id_key'
          ) THEN
            ALTER TABLE conversations ADD CONSTRAINT conversations_post_id_key UNIQUE (post_id);
          END IF;
        END $$;
      `);
    });
  }
}

export function safeJsonParse<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "object") return val as T;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export function formatUser(row: QueryResultRow | undefined | null): User | null {
  if (!row) return null;
  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    avatar_color: String(row.avatar_color),
    headline: String(row.headline || ""),
    bio: String(row.bio || ""),
    can_share: safeJsonParse<string[]>(row.can_share, []),
    want_to_learn: safeJsonParse<string[]>(row.want_to_learn, []),
    preferred_languages: safeJsonParse<string[]>(row.preferred_languages, []),
    work_experience: safeJsonParse<WorkItem[]>(row.work_experience, []),
    education: safeJsonParse<EducationItem[]>(row.education, []),
    achievements: safeJsonParse<AchievementItem[]>(row.achievements, []),
    location: String(row.location || ""),
    created_at: row.created_at as Date | string,
  };
}

export function formatPost(row: QueryResultRow | undefined | null): Post | null {
  if (!row) return null;
  return {
    id: Number(row.id),
    author_id: Number(row.author_id),
    title: String(row.title),
    description: String(row.description),
    tags: safeJsonParse<string[]>(row.tags, []),
    format: row.format as PostFormat,
    interaction_type: (row.interaction_type || "learn") as PostInteractionType,
    location_or_link: String(row.location_or_link || ""),
    availability: String(row.availability || ""),
    max_members: Number(row.max_members || 6),
    status: row.status as PostStatus,
    created_at: row.created_at as Date | string,
  };
}

export default pool;
