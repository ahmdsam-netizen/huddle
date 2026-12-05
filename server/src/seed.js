import bcrypt from "bcryptjs";
import db, { initDb } from "./db.js";

export function seedIfEmpty() {
  initDb();
  const count = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (count > 0) return;

  const passwordHash = bcrypt.hashSync("password123", 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, avatar_color, headline, bio, can_share, want_to_learn, location)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const aaravId = insertUser.run(
    "Aarav Mehta",
    "aarav@huddle.local",
    passwordHash,
    "#C85A3A",
    "Backend Engineer & Distributed Systems Tinkerer",
    "Love sketching architecture diagrams over filter coffee. Always happy to trade backend war stories or learn something completely outside tech.",
    JSON.stringify(["System Design", "Go", "PostgreSQL", "API Craft"]),
    JSON.stringify(["Visual Design", "Rust", "Pottery"]),
    "Bengaluru"
  ).lastInsertRowid;

  const mayaId = insertUser.run(
    "Maya Lin",
    "maya@huddle.local",
    passwordHash,
    "#3D6B5E",
    "UX Researcher & Product Storyteller",
    "I spend my days figuring out why users click what they click. Looking for curious folks to swap frameworks, book recs, and coffee chats.",
    JSON.stringify(["User Interviews", "Design Systems", "Product Strategy", "Figma"]),
    JSON.stringify(["LLM Evals", "TypeScript", "Specialty Coffee"]),
    "San Francisco / Remote"
  ).lastInsertRowid;

  const samiraId = insertUser.run(
    "Samira Patel",
    "samira@huddle.local",
    passwordHash,
    "#8E5572",
    "Indie Builder & Applied AI Engineer",
    "Shipping small AI tools from scratch. Let's nerd out about prompts, evals, pricing, or how to keep side projects fun.",
    JSON.stringify(["AI Agents", "Prompt Evals", "Bootstrapping", "Python"]),
    JSON.stringify(["System Design", "Audio Editing", "Public Speaking"]),
    "London / Remote"
  ).lastInsertRowid;

  const leoId = insertUser.run(
    "Leo Vance",
    "leo@huddle.local",
    passwordHash,
    "#3B5998",
    "Frontend Architect & Weekend Jazz Guitarist",
    "Obsessed with tactile interfaces, React internals, and smooth animations. Down for virtual pair-jams or local coffee.",
    JSON.stringify(["React Internals", "CSS Motion", "Accessibility", "Jazz Harmony"]),
    JSON.stringify(["User Interviews", "Pricing", "Sourdough"]),
    "New York / Remote"
  ).lastInsertRowid;

  const insertPost = db.prepare(`
    INSERT INTO posts (author_id, title, description, tags, format, location_or_link, availability, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const post1Id = insertPost.run(
    aaravId,
    "Coffee & Deep Dive: Designing Resilient Rate Limiters",
    "I've been building a multi-region token bucket rate limiter in Redis + Lua. Would love to meet someone curious about distributed state, race conditions, or trade notes on how you handle abuse protection in your apps!",
    JSON.stringify(["System Design", "Redis", "Backend"]),
    "either",
    "Indiranagar Third Wave or Google Meet",
    "Weekdays after 6 PM or Saturday morning",
    "open"
  ).lastInsertRowid;

  const post2Id = insertPost.run(
    mayaId,
    "Zero-to-One User Interviews: Asking Questions Without Bias",
    "If you're a builder who hates awkward discovery calls, let's do a 45-min knowledge date! I'll share my lightweight interview script & synthesis board, and I'd love to hear what you're building.",
    JSON.stringify(["User Interviews", "Product", "UX Research"]),
    "virtual",
    "Google Meet / Zoom",
    "Tue & Thu afternoons (PST) or flexible",
    "open"
  ).lastInsertRowid;

  const post3Id = insertPost.run(
    samiraId,
    "AI Agents in Production: Evals, Guardrails & Failure Modes",
    "Recently took an agentic workflow from demo to 5k daily users and hit every edge case imaginable. Happy to share what actually worked for evals and latency, and learn how others structure human-in-the-loop flows.",
    JSON.stringify(["AI Agents", "LLM Evals", "Indie Hacking"]),
    "virtual",
    "Zoom or Discord",
    "Flexible this week",
    "open"
  ).lastInsertRowid;

  const post4Id = insertPost.run(
    leoId,
    "Tactile UI Craft: Micro-interactions That Feel Effortless",
    "Let's pull up a few favorite apps and dissect why their transitions, spring physics, and keyboard shortcuts feel so crisp. Bring any UI you're polishing!",
    JSON.stringify(["Frontend", "Design Systems", "React"]),
    "either",
    "SoHo Cafe or Tuple / Meet",
    "Wednesday or Friday mornings",
    "open"
  ).lastInsertRowid;

  const post5Id = insertPost.run(
    aaravId,
    "Rust Ownership Without Tears (Beginner-to-Intermediate)",
    "Trying to level up my Rust mental model beyond fighting the borrow checker. Looking for someone either learning alongside me or willing to jam on lifetimes and traits over a casual chat.",
    JSON.stringify(["Rust", "Systems", "Learning Together"]),
    "virtual",
    "Google Meet",
    "Sunday afternoons",
    "open"
  ).lastInsertRowid;

  // Seed requests:
  // 1. Maya requested Aarav's rate limiter post (pending - so Aarav can approve/pass!)
  const insertReq = db.prepare(`
    INSERT INTO huddle_requests (post_id, requester_id, note, status)
    VALUES (?, ?, ?, ?)
  `);

  insertReq.run(
    post1Id,
    mayaId,
    "Hey Aarav! Not a backend specialist, but I'm working on an API-heavy developer tool and want to understand how rate limits shape UX & error states. Would love to swap notes!",
    "pending"
  );

  // 2. Samira requested Aarav's rate limiter post (approved -> active conversation + proposed Knowledge Date!)
  const samiraReqId = insertReq.run(
    post1Id,
    samiraId,
    "Just hit Redis burst limits on my AI agent gateway last week! Would love to compare sliding-window vs token-bucket setups with you.",
    "approved"
  ).lastInsertRowid;

  // 3. Leo requested Maya's user interviews post (pending)
  insertReq.run(
    post2Id,
    leoId,
    "Count me in! I'm interviewing developers for an open-source UI library and always catch myself leading the witness. Would love your script!",
    "pending"
  );

  // 4. Aarav requested Maya's user interviews post (approved -> conversation unlocked, no date proposed yet)
  const aaravOnMayaReqId = insertReq.run(
    post2Id,
    aaravId,
    "Would love to learn how you synthesize discovery calls quickly without drowning in Notion docs!",
    "approved"
  ).lastInsertRowid;

  // Create Conversations for approved requests
  const insertConvo = db.prepare(`
    INSERT INTO conversations (post_id, request_id, host_id, guest_id)
    VALUES (?, ?, ?, ?)
  `);

  const convo1Id = insertConvo.run(post1Id, samiraReqId, aaravId, samiraId).lastInsertRowid;
  const convo2Id = insertConvo.run(post2Id, aaravOnMayaReqId, mayaId, aaravId).lastInsertRowid;

  const insertMsg = db.prepare(`
    INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
    VALUES (?, ?, ?, ?, ?)
  `);

  insertMsg.run(
    convo1Id,
    null,
    'Aarav approved Samira\'s "Count Me In" request! Say hello and lock in your Knowledge Date.',
    "system",
    "{}"
  );
  insertMsg.run(
    convo1Id,
    aaravId,
    "Hey Samira! Super excited to chat about Redis rate limiters and your AI gateway setup.",
    "text",
    "{}"
  );
  insertMsg.run(
    convo1Id,
    samiraId,
    "Same here! I have a quick architecture diagram of our burst traffic problem. Want to hop on a 45-min call this Saturday?",
    "text",
    "{}"
  );

  const insertDate = db.prepare(`
    INSERT INTO knowledge_dates (conversation_id, post_id, proposer_id, scheduled_at, format, place_or_link, notes, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const date1Id = insertDate.run(
    convo1Id,
    post1Id,
    samiraId,
    "2026-12-12T11:00",
    "virtual",
    "https://meet.google.com/huddle-rate-limit",
    "45 mins: 20m Redis token bucket walkthrough + 25m AI gateway burst case study.",
    "proposed"
  ).lastInsertRowid;

  insertMsg.run(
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
    })
  );

  insertMsg.run(
    convo2Id,
    null,
    'Maya approved Aarav\'s "Count Me In" request! Say hello and lock in your Knowledge Date.',
    "system",
    "{}"
  );
  insertMsg.run(
    convo2Id,
    mayaId,
    "Hey Aarav! Glad you're interested — happy to share my sticky-note synthesis trick whenever you're free this week.",
    "text",
    "{}"
  );
}

// Allow running standalone: node src/seed.js
const isMain = process.argv[1] && process.argv[1].endsWith("seed.js");
if (isMain) {
  seedIfEmpty();
  console.log("Database seeded successfully.");
}
