import "dotenv/config";
import bcrypt from "bcryptjs";
import { initDb, query, withTransaction } from "./db.js";

export async function seedIfEmpty(): Promise<void> {
  await initDb();
  const { rows } = await query<{ count: number }>("SELECT COUNT(*)::int AS count FROM users");
  if (rows[0].count > 0) return;

  const passwordHash = bcrypt.hashSync("password123", 10);

  await withTransaction(async (client) => {
    const insertUser = `
      INSERT INTO users (name, email, password_hash, avatar_color, headline, bio, can_share, want_to_learn, location)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9)
      RETURNING id
    `;

    const aaravId = (
      await client.query<{ id: number }>(insertUser, [
        "Aarav Mehta",
        "aarav@huddle.local",
        passwordHash,
        "#C85A3A",
        "Backend Engineer & Distributed Systems Tinkerer",
        "Love sketching architecture diagrams over filter coffee. Always happy to trade backend war stories or learn something completely outside tech.",
        JSON.stringify(["System Design", "Go", "PostgreSQL", "API Craft"]),
        JSON.stringify(["Visual Design", "Rust", "Pottery"]),
        "Bengaluru",
      ])
    ).rows[0].id;

    const mayaId = (
      await client.query<{ id: number }>(insertUser, [
        "Maya Lin",
        "maya@huddle.local",
        passwordHash,
        "#3D6B5E",
        "UX Researcher & Product Storyteller",
        "I spend my days figuring out why users click what they click. Looking for curious folks to swap frameworks, book recs, and coffee chats.",
        JSON.stringify(["User Interviews", "Design Systems", "Product Strategy", "Figma"]),
        JSON.stringify(["LLM Evals", "TypeScript", "Specialty Coffee"]),
        "San Francisco / Remote",
      ])
    ).rows[0].id;

    const samiraId = (
      await client.query<{ id: number }>(insertUser, [
        "Samira Patel",
        "samira@huddle.local",
        passwordHash,
        "#8E5572",
        "Indie Builder & Applied AI Engineer",
        "Shipping small AI tools from scratch. Let's nerd out about prompts, evals, pricing, or how to keep side projects fun.",
        JSON.stringify(["AI Agents", "Prompt Evals", "Bootstrapping", "Python"]),
        JSON.stringify(["System Design", "Audio Editing", "Public Speaking"]),
        "London / Remote",
      ])
    ).rows[0].id;

    const leoId = (
      await client.query<{ id: number }>(insertUser, [
        "Leo Vance",
        "leo@huddle.local",
        passwordHash,
        "#3B5998",
        "Frontend Architect & Weekend Jazz Guitarist",
        "Obsessed with tactile interfaces, React internals, and smooth animations. Down for virtual pair-jams or local coffee.",
        JSON.stringify(["React Internals", "CSS Motion", "Accessibility", "Jazz Harmony"]),
        JSON.stringify(["User Interviews", "Pricing", "Sourdough"]),
        "New York / Remote",
      ])
    ).rows[0].id;

    const insertPost = `
      INSERT INTO posts (author_id, title, description, tags, format, location_or_link, availability, status)
      VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
      RETURNING id
    `;

    const post1Id = (
      await client.query<{ id: number }>(insertPost, [
        aaravId,
        "Coffee & Deep Dive: Designing Resilient Rate Limiters",
        "I've been building a multi-region token bucket rate limiter in Redis + Lua. Would love to meet folks curious about distributed state, race conditions, or trade notes on how you handle abuse protection in your apps!",
        JSON.stringify(["System Design", "Redis", "Backend"]),
        "either",
        "Indiranagar Third Wave or Google Meet",
        "Weekdays after 6 PM or Saturday morning",
        "open",
      ])
    ).rows[0].id;

    const post2Id = (
      await client.query<{ id: number }>(insertPost, [
        mayaId,
        "Zero-to-One User Interviews: Asking Questions Without Bias",
        "If you're a builder who hates awkward discovery calls, let's do a 45-min knowledge date! I'll share my lightweight interview script & synthesis board, and I'd love to hear what you're building.",
        JSON.stringify(["User Interviews", "Product", "UX Research"]),
        "virtual",
        "Google Meet / Zoom",
        "Tue & Thu afternoons (PST) or flexible",
        "open",
      ])
    ).rows[0].id;

    await client.query(insertPost, [
      samiraId,
      "AI Agents in Production: Evals, Guardrails & Failure Modes",
      "Recently took an agentic workflow from demo to 5k daily users and hit every edge case imaginable. Happy to share what actually worked for evals and latency, and learn how others structure human-in-the-loop flows.",
      JSON.stringify(["AI Agents", "LLM Evals", "Indie Hacking"]),
      "virtual",
      "Zoom or Discord",
      "Flexible this week",
      "open",
    ]);

    await client.query(insertPost, [
      leoId,
      "Tactile UI Craft: Micro-interactions That Feel Effortless",
      "Let's pull up a few favorite apps and dissect why their transitions, spring physics, and keyboard shortcuts feel so crisp. Bring any UI you're polishing!",
      JSON.stringify(["Frontend", "Design Systems", "React"]),
      "either",
      "SoHo Cafe or Tuple / Meet",
      "Wednesday or Friday mornings",
      "open",
    ]);

    await client.query(insertPost, [
      aaravId,
      "Rust Ownership Without Tears (Beginner-to-Intermediate)",
      "Trying to level up my Rust mental model beyond fighting the borrow checker. Looking for folks either learning alongside me or willing to jam on lifetimes and traits over a casual chat.",
      JSON.stringify(["Rust", "Systems", "Learning Together"]),
      "virtual",
      "Google Meet",
      "Sunday afternoons",
      "open",
    ]);

    const insertReq = `
      INSERT INTO huddle_requests (post_id, requester_id, note, status)
      VALUES ($1, $2, $3, $4)
    `;

    // Pending request on post 1 (approving Maya will add her into post 1's existing group with Aarav & Samira!)
    await client.query(insertReq, [
      post1Id,
      mayaId,
      "Hey Aarav! Not a backend specialist, but I'm working on an API-heavy developer tool and want to understand how rate limits shape UX & error states. Would love to join the group!",
      "pending",
    ]);

    await client.query(insertReq, [
      post1Id,
      samiraId,
      "Just hit Redis burst limits on my AI agent gateway last week! Would love to compare sliding-window vs token-bucket setups with you.",
      "approved",
    ]);

    await client.query(insertReq, [
      post2Id,
      leoId,
      "Count me in! I'm interviewing developers for an open-source UI library and always catch myself leading the witness. Would love your script!",
      "pending",
    ]);

    await client.query(insertReq, [
      post2Id,
      aaravId,
      "Would love to learn how you synthesize discovery calls quickly without drowning in Notion docs!",
      "approved",
    ]);

    // Create one group conversation per post that has approved members
    const insertConvo = `
      INSERT INTO conversations (post_id, host_id)
      VALUES ($1, $2)
      RETURNING id
    `;

    const convo1Id = (await client.query<{ id: number }>(insertConvo, [post1Id, aaravId])).rows[0].id;
    const convo2Id = (await client.query<{ id: number }>(insertConvo, [post2Id, mayaId])).rows[0].id;

    const insertMember = `
      INSERT INTO conversation_members (conversation_id, user_id, role)
      VALUES ($1, $2, $3)
    `;

    await client.query(insertMember, [convo1Id, aaravId, "host"]);
    await client.query(insertMember, [convo1Id, samiraId, "member"]);

    await client.query(insertMember, [convo2Id, mayaId, "host"]);
    await client.query(insertMember, [convo2Id, aaravId, "member"]);

    const insertMsg = `
      INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
      VALUES ($1, $2, $3, $4, $5::jsonb)
    `;

    await client.query(insertMsg, [
      convo1Id,
      null,
      'Samira Patel joined the huddle group! Say hello and lock in your Knowledge Date.',
      "system",
      "{}",
    ]);
    await client.query(insertMsg, [
      convo1Id,
      aaravId,
      "Hey Samira! Super excited to chat about Redis rate limiters and your AI gateway setup.",
      "text",
      "{}",
    ]);
    await client.query(insertMsg, [
      convo1Id,
      samiraId,
      "Same here! I have a quick architecture diagram of our burst traffic problem. Want to hop on a 45-min call this Saturday?",
      "text",
      "{}",
    ]);

    const date1Id = (
      await client.query<{ id: number }>(
        `INSERT INTO knowledge_dates (conversation_id, post_id, proposer_id, scheduled_at, format, place_or_link, notes, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          convo1Id,
          post1Id,
          samiraId,
          "2026-12-12T11:00",
          "virtual",
          "https://meet.google.com/huddle-rate-limit",
          "45 mins: 20m Redis token bucket walkthrough + 25m AI gateway burst case study.",
          "proposed",
        ]
      )
    ).rows[0].id;

    await client.query(insertMsg, [
      convo1Id,
      samiraId,
      "Proposed a Knowledge Date",
      "date_proposal",
      JSON.stringify({
        date_id: Number(date1Id),
        scheduled_at: "2026-12-12T11:00",
        format: "virtual",
        place_or_link: "https://meet.google.com/huddle-rate-limit",
        notes: "45 mins: 20m Redis token bucket walkthrough + 25m AI gateway burst case study.",
        status: "proposed",
        proposer_name: "Samira Patel",
      }),
    ]);

    await client.query(insertMsg, [
      convo2Id,
      null,
      'Aarav Mehta joined the huddle group! Say hello and lock in your Knowledge Date.',
      "system",
      "{}",
    ]);
    await client.query(insertMsg, [
      convo2Id,
      mayaId,
      "Hey Aarav! Glad you're interested — happy to share my sticky-note synthesis trick whenever you're free this week.",
      "text",
      "{}",
    ]);
  });
}

const isMain = process.argv[1] && process.argv[1].endsWith("seed.ts");
if (isMain) {
  seedIfEmpty()
    .then(() => {
      console.log("PostgreSQL database seeded successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Failed to seed database:", err);
      process.exit(1);
    });
}
