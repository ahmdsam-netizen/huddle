import "dotenv/config";
import bcrypt from "bcryptjs";
import { initDb, query, withTransaction } from "./db.js";

const DEMO_BACKGROUNDS: Record<
  string,
  { work: unknown[]; education: unknown[]; achievements: unknown[] }
> = {
  "aarav@huddle.local": {
    work: [
      {
        id: "w-aarav-1",
        role: "Staff Backend Engineer",
        organization: "PulseGrid Systems",
        period: "2023 – Present",
        description: "Leading distributed rate limiting and multi-region API gateway reliability.",
      },
      {
        id: "w-aarav-2",
        role: "Software Engineer",
        organization: "KitePay",
        period: "2020 – 2023",
        description: "Built Go microservices and PostgreSQL ledger pipelines.",
      },
    ],
    education: [
      {
        id: "e-aarav-1",
        degree: "B.Tech in Computer Science",
        institution: "NIT Surathkal",
        period: "2016 – 2020",
        details: "Distributed systems lab & campus robotics lead.",
      },
    ],
    achievements: [
      {
        id: "a-aarav-1",
        kind: "Project",
        title: "Open-source Redis Token Bucket Library (2.1k stars)",
        context: "GitHub",
        year: "2025",
      },
      {
        id: "a-aarav-2",
        kind: "Talk",
        title: "Speaker: Graceful Degradation at Scale",
        context: "GopherCon India",
        year: "2024",
      },
    ],
  },
  "maya@huddle.local": {
    work: [
      {
        id: "w-maya-1",
        role: "Lead UX Researcher",
        organization: "Northstar Studio",
        period: "2022 – Present",
        description: "Running generative discovery and product clarity sprints for B2B tools.",
      },
    ],
    education: [
      {
        id: "e-maya-1",
        degree: "M.Des in Human-Computer Interaction",
        institution: "California College of the Arts",
        period: "2018 – 2020",
      },
    ],
    achievements: [
      {
        id: "a-maya-1",
        kind: "Award",
        title: "Core77 Design Award Honoree — Research Tools",
        context: "Core77",
        year: "2024",
      },
    ],
  },
  "samira@huddle.local": {
    work: [
      {
        id: "w-samira-1",
        role: "Founder & Applied AI Engineer",
        organization: "EvalCraft",
        period: "2024 – Present",
        description: "Building lightweight eval harnesses for production LLM agents.",
      },
    ],
    education: [
      {
        id: "e-samira-1",
        degree: "MSc in Machine Learning",
        institution: "University College London",
        period: "2019 – 2020",
      },
    ],
    achievements: [
      {
        id: "a-samira-1",
        kind: "Achievement",
        title: "Grew bootstrapped AI devtool to 5,000+ daily users",
        context: "EvalCraft",
        year: "2026",
      },
    ],
  },
  "leo@huddle.local": {
    work: [
      {
        id: "w-leo-1",
        role: "Principal Frontend Architect",
        organization: "Looma Interactive",
        period: "2021 – Present",
        description: "Design systems, spring physics motion, and accessible web graphics.",
      },
    ],
    education: [
      {
        id: "e-leo-1",
        degree: "B.S. in Computer Science & Music",
        institution: "NYU",
        period: "2015 – 2019",
      },
    ],
    achievements: [
      {
        id: "a-leo-1",
        kind: "Certification",
        title: "IAAP Web Accessibility Specialist (WAS)",
        context: "IAAP",
        year: "2023",
      },
    ],
  },
  "elena@huddle.local": {
    work: [
      {
        id: "w-elena-1",
        role: "Staff Product Manager",
        organization: "Vektor Cloud",
        period: "2022 – Present",
        description: "Shaping usage-based monetization, enterprise packaging, and PLG activation.",
      },
    ],
    education: [
      {
        id: "e-elena-1",
        degree: "M.Sc. in Management & Technology",
        institution: "TU Munich",
        period: "2017 – 2019",
      },
    ],
    achievements: [
      {
        id: "a-elena-1",
        kind: "Talk",
        title: "Why Seat-Based Pricing Breaks for AI Products",
        context: "SaaStr Europa",
        year: "2025",
      },
    ],
  },
  "marcus@huddle.local": {
    work: [
      {
        id: "w-marcus-1",
        role: "Principal Security Engineer",
        organization: "Aegis Labs",
        period: "2021 – Present",
        description: "Threat modeling multi-tenant AI workflows, OAuth2 token exchange, and zero-trust sandboxes.",
      },
    ],
    education: [
      {
        id: "e-marcus-1",
        degree: "B.Comp. in Information Security",
        institution: "NUS Singapore",
        period: "2015 – 2019",
      },
    ],
    achievements: [
      {
        id: "a-marcus-1",
        kind: "Project",
        title: "Maintainer of OAuth2 Sandbox Audit Checklist",
        context: "Open Source",
        year: "2025",
      },
    ],
  },
  "nadia@huddle.local": {
    work: [
      {
        id: "w-nadia-1",
        role: "Senior Design Engineer",
        organization: "Atelier Digital",
        period: "2022 – Present",
        description: "Crafting editorial typography systems, tactile motion, and WebGL canvases.",
      },
    ],
    education: [
      {
        id: "e-nadia-1",
        degree: "B.A. in Visual Communication",
        institution: "RISD",
        period: "2016 – 2020",
      },
    ],
    achievements: [
      {
        id: "a-nadia-1",
        kind: "Award",
        title: "Site of the Month Finalist — Interactive Essay",
        context: "Awwwards",
        year: "2025",
      },
    ],
  },
  "devon@huddle.local": {
    work: [
      {
        id: "w-devon-1",
        role: "Head of Analytics Engineering",
        organization: "Northmetric",
        period: "2023 – Present",
        description: "Building metric trees, experimentation platforms, and clean warehouse models.",
      },
    ],
    education: [
      {
        id: "e-devon-1",
        degree: "M.S. in Statistics",
        institution: "University of Toronto",
        period: "2017 – 2019",
      },
    ],
    achievements: [
      {
        id: "a-devon-1",
        kind: "Achievement",
        title: "Cut experiment read-out cycle from 10 days to 2 hours",
        context: "Northmetric",
        year: "2025",
      },
    ],
  },
};

async function seedDemoFeedbackIfEmpty(): Promise<void> {
  const { rows: fbCountRows } = await query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM huddle_feedback"
  );
  if (fbCountRows[0].count > 0) return;

  const { rows: demoUsers } = await query<{ id: number; email: string }>(
    "SELECT id, email FROM users WHERE email LIKE '%@huddle.local'"
  );
  if (demoUsers.length === 0) return;

  const byEmail = new Map(demoUsers.map((u) => [u.email, u.id]));
  const aaravId = byEmail.get("aarav@huddle.local");
  const mayaId = byEmail.get("maya@huddle.local");
  const samiraId = byEmail.get("samira@huddle.local");
  const leoId = byEmail.get("leo@huddle.local");
  if (!aaravId || !mayaId || !samiraId || !leoId) return;

  const { rows: postRows } = await query<{ id: number; author_id: number; title: string }>(
    "SELECT id, author_id, title FROM posts ORDER BY id ASC"
  );
  const firstPostBy = (authorId: number) =>
    postRows.find((p) => p.author_id === authorId)?.id ?? null;

  const entries: Array<{
    recipientId: number;
    reviewerId: number;
    postId: number | null;
    rating: number;
    highlightTag: string;
    comment: string;
  }> = [
    {
      recipientId: aaravId,
      reviewerId: samiraId,
      postId: firstPostBy(aaravId),
      rating: 5,
      highlightTag: "Deep Expertise",
      comment:
        "Aarav broke down Redis Lua race conditions with crystal-clear diagrams. We adapted his token-bucket pattern into our AI gateway the very next day.",
    },
    {
      recipientId: aaravId,
      reviewerId: mayaId,
      postId: firstPostBy(mayaId),
      rating: 5,
      highlightTag: "Great Listener",
      comment:
        "Even as a participant, Aarav asked super thoughtful questions about synthesis workflows and shared practical Notion templates afterward.",
    },
    {
      recipientId: mayaId,
      reviewerId: aaravId,
      postId: firstPostBy(mayaId),
      rating: 5,
      highlightTag: "Actionable Ideas",
      comment:
        "Maya's bias-free discovery script completely changed how I run customer calls. Super structured session with concrete examples.",
    },
    {
      recipientId: mayaId,
      reviewerId: leoId,
      postId: firstPostBy(mayaId),
      rating: 5,
      highlightTag: "Clear Thinker",
      comment:
        "Loved jamming on developer research methods — Maya immediately spotted three leading questions in my draft interview guide.",
    },
    {
      recipientId: samiraId,
      reviewerId: aaravId,
      postId: firstPostBy(samiraId),
      rating: 5,
      highlightTag: "Well-Prepared",
      comment:
        "Samira walked through real production eval failure modes with zero fluff. Honest, pragmatic, and packed with takeaways.",
    },
    {
      recipientId: leoId,
      reviewerId: mayaId,
      postId: firstPostBy(leoId),
      rating: 5,
      highlightTag: "Creative Craft",
      comment:
        "Leo has an incredible eye for micro-interactions. Watching him tune spring curves live gave our team instant ideas for our onboarding flow.",
    },
  ];

  for (const fb of entries) {
    await query(
      `INSERT INTO huddle_feedback (recipient_id, reviewer_id, post_id, rating, highlight_tag, comment)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [fb.recipientId, fb.reviewerId, fb.postId, fb.rating, fb.highlightTag, fb.comment]
    );
  }
}

async function backfillJoinMessageMetadata(): Promise<void> {
  const { rows: sysMsgs } = await query<{ id: number; content: string }>(
    `SELECT id, content FROM messages
     WHERE type = 'system'
       AND metadata = '{}'::jsonb
       AND content LIKE '%joined the huddle group%'`
  );
  if (sysMsgs.length === 0) return;

  const { rows: users } = await query<{ id: number; name: string }>("SELECT id, name FROM users");
  for (const m of sysMsgs) {
    const matched = users.find((u) => m.content.startsWith(`${u.name} `));
    if (matched) {
      await query(
        `UPDATE messages SET metadata = $1::jsonb WHERE id = $2`,
        [
          JSON.stringify({
            event: "member_joined",
            joined_user_id: Number(matched.id),
            joined_user_name: matched.name,
          }),
          m.id,
        ]
      );
    }
  }
}

async function ensureExtraDemoPersonas(): Promise<void> {
  const passwordHash = bcrypt.hashSync("password123", 10);

  const extraPersonas = [
    {
      name: "Elena Rostova",
      email: "elena@huddle.local",
      avatar_color: "#4A6B82",
      headline: "Staff Product Manager & Pricing Strategist",
      bio: "Obsessed with how pricing pages shape user trust. Always up for dissecting packaging experiments or swapping B2B SaaS notes.",
      can_share: ["Monetization", "B2B SaaS", "PLG", "Roadmapping"],
      want_to_learn: ["SQL", "Rust", "Ceramic Design"],
      location: "Berlin / Remote",
      post: {
        title: "Pricing & Packaging Teardowns for AI DevTools",
        description:
          "Credits, hybrid seats, or outcome tiers? Let's pull up 3 real pricing pages, critique what builds trust vs friction, and trade playbook notes.",
        tags: ["Pricing", "Product Strategy", "AI DevTools"],
        format: "virtual",
        location_or_link: "Google Meet",
        availability: "2026-12-18T17:30",
      },
    },
    {
      name: "Marcus Chen",
      email: "marcus@huddle.local",
      avatar_color: "#6B5B95",
      headline: "Principal Security Engineer & Threat Modeler",
      bio: "Helping teams ship fast without leaving silent auth or sandbox holes behind. Down for crisp architecture reviews over kopi.",
      can_share: ["AppSec", "OAuth2", "Zero Trust", "Threat Modeling"],
      want_to_learn: ["UX Research", "Pricing", "Public Speaking"],
      location: "Singapore / Remote",
      post: {
        title: "20-Minute Threat Modeling for Fast-Moving Teams",
        description:
          "How to spot the 3 highest-risk failure modes in a new API or agent workflow before launch without slowing product velocity.",
        tags: ["Security", "Architecture", "OAuth2"],
        format: "virtual",
        location_or_link: "Zoom",
        availability: "2026-12-19T14:00",
      },
    },
    {
      name: "Nadia Al-Mansoor",
      email: "nadia@huddle.local",
      avatar_color: "#B5651D",
      headline: "Senior Design Engineer & Creative Technologist",
      bio: "Bridging Swiss editorial grids and fluid web interactions. Looking to trade typography craft for systems and AI insights.",
      can_share: ["Design Systems", "Typography", "Motion UI", "WebGL"],
      want_to_learn: ["Distributed Systems", "AI Agents", "Technical Writing"],
      location: "Dubai / Remote",
      post: {
        title: "Editorial Typography & Minimalist Interfaces in Practice",
        description:
          "Bring a product screen that feels busy—we'll strip away visual noise together using hierarchy, spacing, and restraint.",
        tags: ["Typography", "Minimalism", "Design Engineering"],
        format: "either",
        location_or_link: "DIFC Coffee or Google Meet",
        availability: "2026-12-21T16:00",
      },
    },
    {
      name: "Devon Brooks",
      email: "devon@huddle.local",
      avatar_color: "#2F5D50",
      headline: "Head of Analytics Engineering & Experimentation",
      bio: "Turning messy product events into decisions teams actually trust. Curious about LLM evals and lean frontend craft.",
      can_share: ["Analytics", "dbt", "Experimentation", "Metric Trees"],
      want_to_learn: ["LLM Evals", "Frontend Craft", "Angel Investing"],
      location: "Toronto / Remote",
      post: {
        title: "Metric Trees That Prevent Vanity Dashboards",
        description:
          "Let's map your product's North Star into 4-5 leading behavioral inputs so your team knows what actually moves retention.",
        tags: ["Analytics", "Experimentation", "Product"],
        format: "virtual",
        location_or_link: "Google Meet",
        availability: "2026-12-22T18:00",
      },
    },
  ];

  let newlyCreatedAny = false;

  await withTransaction(async (client) => {
    const idByEmail = new Map<string, number>();

    for (const p of extraPersonas) {
      const existing = await client.query<{ id: number }>(
        "SELECT id FROM users WHERE email = $1",
        [p.email]
      );
      if (existing.rows[0]) {
        idByEmail.set(p.email, Number(existing.rows[0].id));
        continue;
      }

      newlyCreatedAny = true;
      const bg = DEMO_BACKGROUNDS[p.email];
      const userRes = await client.query<{ id: number }>(
        `INSERT INTO users (name, email, password_hash, avatar_color, headline, bio, can_share, want_to_learn, work_experience, education, achievements, location)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, $12)
         RETURNING id`,
        [
          p.name,
          p.email,
          passwordHash,
          p.avatar_color,
          p.headline,
          p.bio,
          JSON.stringify(p.can_share),
          JSON.stringify(p.want_to_learn),
          JSON.stringify(bg?.work || []),
          JSON.stringify(bg?.education || []),
          JSON.stringify(bg?.achievements || []),
          p.location,
        ]
      );
      const userId = Number(userRes.rows[0].id);
      idByEmail.set(p.email, userId);

      await client.query(
        `INSERT INTO posts (author_id, title, description, tags, format, location_or_link, availability, status)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, 'open')`,
        [
          userId,
          p.post.title,
          p.post.description,
          JSON.stringify(p.post.tags),
          p.post.format,
          p.post.location_or_link,
          p.post.availability,
        ]
      );
    }

    if (!newlyCreatedAny) return;

    const elenaId = idByEmail.get("elena@huddle.local");
    const marcusId = idByEmail.get("marcus@huddle.local");
    const nadiaId = idByEmail.get("nadia@huddle.local");
    const devonId = idByEmail.get("devon@huddle.local");

    if (elenaId && marcusId && nadiaId) {
      const elenaPostRes = await client.query<{ id: number }>(
        "SELECT id FROM posts WHERE author_id = $1 ORDER BY id ASC LIMIT 1",
        [elenaId]
      );
      const elenaPostId = elenaPostRes.rows[0]?.id;

      if (elenaPostId) {
        await client.query(
          `INSERT INTO huddle_requests (post_id, requester_id, note, status)
           VALUES ($1, $2, $3, 'approved') ON CONFLICT (post_id, requester_id) DO NOTHING`,
          [
            elenaPostId,
            marcusId,
            "Working on usage-based rate limits for security APIs—would love to swap pricing notes.",
          ]
        );
        await client.query(
          `INSERT INTO huddle_requests (post_id, requester_id, note, status)
           VALUES ($1, $2, $3, 'approved') ON CONFLICT (post_id, requester_id) DO NOTHING`,
          [
            elenaPostId,
            nadiaId,
            "Designing a cleaner pricing table right now and would love your clarity lens!",
          ]
        );

        const convoRes = await client.query<{ id: number }>(
          `INSERT INTO conversations (post_id, host_id)
           VALUES ($1, $2)
           ON CONFLICT (post_id) DO UPDATE SET post_id = EXCLUDED.post_id
           RETURNING id`,
          [elenaPostId, elenaId]
        );
        const convoId = Number(convoRes.rows[0].id);

        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role)
           VALUES ($1, $2, 'host') ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [convoId, elenaId]
        );
        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role)
           VALUES ($1, $2, 'member') ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [convoId, marcusId]
        );
        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role)
           VALUES ($1, $2, 'member') ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [convoId, nadiaId]
        );

        const kdRes = await client.query<{ id: number }>(
          `INSERT INTO knowledge_dates (conversation_id, post_id, proposer_id, scheduled_at, format, place_or_link, notes, status)
           VALUES ($1, $2, $3, $4, 'virtual', 'https://meet.google.com/huddle-pricing', 'Bring one pricing page you admire or want to rework.', 'proposed')
           RETURNING id`,
          [convoId, elenaPostId, elenaId, "2026-12-18T17:30"]
        );
        const kdId = Number(kdRes.rows[0].id);

        await client.query(
          `INSERT INTO knowledge_date_votes (date_id, user_id, vote)
           VALUES ($1, $2, 'up') ON CONFLICT (date_id, user_id) DO NOTHING`,
          [kdId, marcusId]
        );

        await client.query(
          `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
           VALUES ($1, $2, 'Host set the preferred Knowledge Date', 'date_proposal', $3::jsonb)`,
          [
            convoId,
            elenaId,
            JSON.stringify({
              date_id: kdId,
              scheduled_at: "2026-12-18T17:30",
              format: "virtual",
              place_or_link: "https://meet.google.com/huddle-pricing",
              notes: "Bring one pricing page you admire or want to rework.",
              status: "proposed",
              proposer_name: "Elena Rostova",
            }),
          ]
        );
        await client.query(
          `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
           VALUES ($1, NULL, 'Marcus Chen has joined this Huddle.', 'system', $2::jsonb)`,
          [
            convoId,
            JSON.stringify({
              event: "member_joined",
              joined_user_id: marcusId,
              joined_user_name: "Marcus Chen",
            }),
          ]
        );
        await client.query(
          `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
           VALUES ($1, NULL, 'Nadia Al-Mansoor has joined this Huddle.', 'system', $2::jsonb)`,
          [
            convoId,
            JSON.stringify({
              event: "member_joined",
              joined_user_id: nadiaId,
              joined_user_name: "Nadia Al-Mansoor",
            }),
          ]
        );
        await client.query(
          `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
           VALUES ($1, $2, 'Welcome Marcus and Nadia! Drop a vote on the Friday slot whenever you get a moment.', 'text', '{}'::jsonb)`,
          [convoId, elenaId]
        );

        await client.query(
          `INSERT INTO huddle_feedback (recipient_id, reviewer_id, post_id, rating, highlight_tag, comment)
           VALUES
             ($1, $2, $3, 5, 'Actionable Ideas', 'Elena spotted two hidden friction points in our pricing tiers within ten minutes.'),
             ($2, $1, $3, 5, 'Deep Expertise', 'Marcus brought razor-sharp security and abuse-prevention considerations to the packaging discussion.')`,
          [elenaId, marcusId, elenaPostId]
        );
      }

      if (devonId) {
        const marcusPostRes = await client.query<{ id: number }>(
          "SELECT id FROM posts WHERE author_id = $1 ORDER BY id ASC LIMIT 1",
          [marcusId]
        );
        if (marcusPostRes.rows[0]) {
          await client.query(
            `INSERT INTO huddle_requests (post_id, requester_id, note, status)
             VALUES ($1, $2, 'Building a new telemetry ingestion endpoint—would love a 20-min threat model check.', 'pending')
             ON CONFLICT (post_id, requester_id) DO NOTHING`,
            [marcusPostRes.rows[0].id, devonId]
          );
        }
      }
    }
  });
}

export async function seedIfEmpty(): Promise<void> {
  await initDb();
  const { rows } = await query<{ count: number }>("SELECT COUNT(*)::int AS count FROM users");
  if (rows[0].count > 0) {
    // Backfill demo personas if upgrading an existing DB that didn't have background columns yet
    for (const [email, bg] of Object.entries(DEMO_BACKGROUNDS)) {
      await query(
        `UPDATE users
         SET work_experience = $1::jsonb, education = $2::jsonb, achievements = $3::jsonb
         WHERE email = $4
           AND work_experience = '[]'::jsonb
           AND education = '[]'::jsonb
           AND achievements = '[]'::jsonb`,
        [JSON.stringify(bg.work), JSON.stringify(bg.education), JSON.stringify(bg.achievements), email]
      );
    }
    await seedDemoFeedbackIfEmpty();
    await backfillJoinMessageMetadata();
    await ensureExtraDemoPersonas();
    return;
  }

  const passwordHash = bcrypt.hashSync("password123", 10);

  await withTransaction(async (client) => {
    const insertUser = `
      INSERT INTO users (name, email, password_hash, avatar_color, headline, bio, can_share, want_to_learn, work_experience, education, achievements, location)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11::jsonb, $12)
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
        JSON.stringify(DEMO_BACKGROUNDS["aarav@huddle.local"].work),
        JSON.stringify(DEMO_BACKGROUNDS["aarav@huddle.local"].education),
        JSON.stringify(DEMO_BACKGROUNDS["aarav@huddle.local"].achievements),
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
        JSON.stringify(DEMO_BACKGROUNDS["maya@huddle.local"].work),
        JSON.stringify(DEMO_BACKGROUNDS["maya@huddle.local"].education),
        JSON.stringify(DEMO_BACKGROUNDS["maya@huddle.local"].achievements),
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
        JSON.stringify(DEMO_BACKGROUNDS["samira@huddle.local"].work),
        JSON.stringify(DEMO_BACKGROUNDS["samira@huddle.local"].education),
        JSON.stringify(DEMO_BACKGROUNDS["samira@huddle.local"].achievements),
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
        JSON.stringify(DEMO_BACKGROUNDS["leo@huddle.local"].work),
        JSON.stringify(DEMO_BACKGROUNDS["leo@huddle.local"].education),
        JSON.stringify(DEMO_BACKGROUNDS["leo@huddle.local"].achievements),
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
      "Samira Patel has joined this Huddle.",
      "system",
      JSON.stringify({
        event: "member_joined",
        joined_user_id: samiraId,
        joined_user_name: "Samira Patel",
      }),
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
          aaravId,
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
      aaravId,
      "Host set the preferred Knowledge Date",
      "date_proposal",
      JSON.stringify({
        date_id: Number(date1Id),
        scheduled_at: "2026-12-12T11:00",
        format: "virtual",
        place_or_link: "https://meet.google.com/huddle-rate-limit",
        notes: "45 mins: 20m Redis token bucket walkthrough + 25m AI gateway burst case study.",
        status: "proposed",
        proposer_name: "Aarav Mehta",
      }),
    ]);

    await client.query(insertMsg, [
      convo2Id,
      null,
      "Aarav Mehta has joined this Huddle.",
      "system",
      JSON.stringify({
        event: "member_joined",
        joined_user_id: aaravId,
        joined_user_name: "Aarav Mehta",
      }),
    ]);
    await client.query(insertMsg, [
      convo2Id,
      mayaId,
      "Hey Aarav! Glad you're interested — happy to share my sticky-note synthesis trick whenever you're free this week.",
      "text",
      "{}",
    ]);
  });

  await seedDemoFeedbackIfEmpty();
  await ensureExtraDemoPersonas();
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
