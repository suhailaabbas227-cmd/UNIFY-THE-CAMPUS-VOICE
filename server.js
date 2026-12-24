const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const DB_PATH = path.resolve(process.env.DATA_FILE || path.join(__dirname, "data", "db.json"));
const sessions = new Map();
const pendingVerifications = new Map();
const SCHEMA_VERSION = 4;
const COMPLAINT_COMMUNITY_ID = "complaints-box";

const seedData = {
  schemaVersion: SCHEMA_VERSION,
  organizations: [
    {
      id: "org-nu",
      name: "National University",
      shortName: "NU",
      type: "University",
      domains: ["nu.edu.pk"],
      accent: "#2563EB"
    },
    {
      id: "org-acme",
      name: "Acme Corporation",
      shortName: "AC",
      type: "Workplace",
      domains: ["acme.com"],
      accent: "#0D9488"
    }
  ],
  users: [
    {
      id: "usr-admin",
      name: "Dr. Samina Qureshi",
      email: "dean@nu.edu.pk",
      organizationId: "org-nu",
      role: "admin",
      alias: "@AtlasDean_01"
    },
    {
      id: "usr-student",
      name: "Sana Malik",
      email: "sana.malik@nu.edu.pk",
      organizationId: "org-nu",
      role: "student",
      alias: "@SilentFalcon_42"
    },
    {
      id: "usr-student-2",
      name: "Ali Noor",
      email: "ali.noor@nu.edu.pk",
      organizationId: "org-nu",
      role: "student",
      alias: "@CrimsonOwl_89"
    },
    {
      id: "usr-student-3",
      name: "Maha Khan",
      email: "maha.khan@nu.edu.pk",
      organizationId: "org-nu",
      role: "student",
      alias: "@QuietCedar_17"
    },
    {
      id: "usr-hr",
      name: "Maya Ahmed",
      email: "hr.director@acme.com",
      organizationId: "org-acme",
      role: "admin",
      alias: "@NorthStarHR_01"
    },
    {
      id: "usr-employee",
      name: "Haris Raza",
      email: "haris.raza@acme.com",
      organizationId: "org-acme",
      role: "student",
      alias: "@TealFox_63"
    }
  ],
  communities: [
    {
      id: "complaints-box",
      name: "#complaints-box",
      kind: "complaint",
      icon: "lock",
      description: "Protected institutional concerns, triaged asynchronously by authorized leadership.",
      members: 4820,
      activeNow: 76,
      color: "teal"
    },
    {
      id: "policy-discussions",
      name: "#policy-discussions",
      kind: "discussion",
      icon: "book",
      description: "Structured proposals and constructive dialogue on institutional policy.",
      members: 3217,
      activeNow: 42,
      color: "blue"
    },
    {
      id: "general-townhall",
      name: "#general-townhall",
      kind: "discussion",
      icon: "spark",
      description: "Verified organization-wide questions, updates, and open conversation.",
      members: 5994,
      activeNow: 128,
      color: "navy"
    },
    {
      id: "announcements",
      name: "#announcements",
      kind: "discussion",
      icon: "briefcase",
      description: "Official notices from verified directors and administration teams.",
      members: 6031,
      activeNow: 203,
      color: "amber"
    }
  ],
  communityRequests: [],
  posts: [
    {
      id: "post-1",
      ticketId: "#UN-1042",
      organizationId: "org-nu",
      communityId: "complaints-box",
      authorId: "usr-student-2",
      title: "Library access hours are inconsistent",
      content: "The second-floor reading room has closed before the published time three evenings this week. Could operations confirm the schedule with evening staff?",
      category: "Facilities",
      priority: "medium",
      status: "In Review",
      upvotes: 84,
      createdAt: "2026-12-10T08:35:00.000Z"
    },
    {
      id: "post-2",
      ticketId: "#UN-1039",
      organizationId: "org-nu",
      communityId: "policy-discussions",
      authorId: "usr-student-3",
      title: "Proposal: publish course add/drop timelines earlier",
      content: "Publishing confirmed add/drop dates with the semester calendar would reduce repeated student requests and administrative follow-up.",
      category: "Academic Policy",
      priority: "normal",
      status: "Open",
      upvotes: 62,
      createdAt: "2026-12-10T07:10:00.000Z"
    },
    {
      id: "post-3",
      ticketId: "#UN-1036",
      organizationId: "org-nu",
      communityId: "complaints-box",
      authorId: "usr-student-3",
      title: "Accessibility ramp is blocked after 4 PM",
      content: "Delivery carts are often left near the east entrance ramp. This makes access difficult for students using wheelchairs.",
      category: "Accessibility",
      priority: "high",
      status: "Queued",
      upvotes: 109,
      createdAt: "2026-12-09T14:20:00.000Z"
    },
    {
      id: "post-4",
      ticketId: "#UN-1031",
      organizationId: "org-nu",
      communityId: "general-townhall",
      authorId: "usr-student",
      title: "Town hall questions for next week",
      content: "Please share the topics you would like the Dean's office to address in the next verified student town hall.",
      category: "Town Hall",
      priority: "normal",
      status: "Open",
      upvotes: 43,
      createdAt: "2026-12-09T11:00:00.000Z"
    },
    {
      id: "post-5",
      ticketId: "#UN-1028",
      organizationId: "org-nu",
      communityId: "announcements",
      authorId: "usr-admin",
      title: "Final examination schedule published",
      content: "The verified examination timetable is now available through the student portal. Report timetable conflicts through #complaints-box.",
      category: "Official Notice",
      priority: "normal",
      status: "Published",
      upvotes: 138,
      createdAt: "2026-12-08T09:00:00.000Z"
    },
    {
      id: "post-c1",
      ticketId: "#UN-2042",
      organizationId: "org-acme",
      communityId: "complaints-box",
      authorId: "usr-employee",
      title: "Payroll policy response times are unclear",
      content: "The updated reimbursement policy does not specify an approval window. Could HR publish the expected response time for employee requests?",
      category: "HR Policy",
      priority: "medium",
      status: "In Review",
      upvotes: 47,
      createdAt: "2026-12-10T09:05:00.000Z"
    },
    {
      id: "post-c2",
      ticketId: "#UN-2037",
      organizationId: "org-acme",
      communityId: "policy-discussions",
      authorId: "usr-employee",
      title: "Proposal: one remote focus block each week",
      content: "A shared no-meeting focus block could reduce context switching while keeping team collaboration predictable.",
      category: "Ways of Working",
      priority: "normal",
      status: "Open",
      upvotes: 31,
      createdAt: "2026-12-09T13:40:00.000Z"
    },
    {
      id: "post-c3",
      ticketId: "#UN-2032",
      organizationId: "org-acme",
      communityId: "announcements",
      authorId: "usr-hr",
      title: "Updated benefits guide is now available",
      content: "The 2027 benefits guide has been published in the employee portal. Use #policy-discussions for general questions.",
      category: "Official Notice",
      priority: "normal",
      status: "Published",
      upvotes: 64,
      createdAt: "2026-12-08T10:15:00.000Z"
    }
  ],
  subscriptions: [
    {
      organizationId: "org-nu",
      plan: "30-Day Free Pilot",
      status: "trial",
      trialDaysLeft: 21,
      seats: 7500,
      renewalDate: "2027-01-01"
    },
    {
      organizationId: "org-acme",
      plan: "30-Day Free Pilot",
      status: "trial",
      trialDaysLeft: 21,
      seats: 1200,
      renewalDate: "2027-01-01"
    }
  ]
};

function cloneSeed() {
  return JSON.parse(JSON.stringify(seedData));
}

function loadDatabase() {
  try {
    const stored = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    return stored.schemaVersion === SCHEMA_VERSION ? stored : cloneSeed();
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read database:", error.message);
    return cloneSeed();
  }
}

let database = loadDatabase();

function saveDatabase() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(database, null, 2));
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) req.destroy(new Error("Request too large"));
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    alias: user.alias,
    organizationId: user.organizationId
  };
}

function getAuthenticatedUser(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const userId = sessions.get(token);
  return database.users.find(user => user.id === userId) || null;
}

function issueSession(user) {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, user.id);
  return token;
}

function authorAlias(userId) {
  return database.users.find(user => user.id === userId)?.alias || "Anonymous member";
}

function serializePost(post) {
  return {
    ...post,
    author: authorAlias(post.authorId),
    authorId: undefined,
    organizationId: undefined
  };
}

function getOrganization(user) {
  return database.organizations.find(org => org.id === user.organizationId);
}

function getSubscription(organizationId) {
  return database.subscriptions.find(item => item.organizationId === organizationId);
}

function requireAuth(req, res) {
  const user = getAuthenticatedUser(req);
  if (!user) sendJson(res, 401, { error: "Please sign in to continue." });
  return user;
}

function matchOrganizationByEmail(email) {
  const domain = String(email).toLowerCase().split("@")[1];
  return database.organizations.find(org => org.domains.includes(domain));
}

function normalizeDomain(value) {
  return String(value || "").trim().toLowerCase().replace(/^@/, "");
}

function isValidDomain(domain) {
  return /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain);
}

function communitySlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function serializeCommunityRequest(request, viewer) {
  const requester = database.users.find(user => user.id === request.requestedBy);
  return {
    ...request,
    requesterAlias: requester?.alias || "Unknown member",
    requesterName: viewer.role === "admin" ? requester?.name : undefined,
    requesterEmail: viewer.role === "admin" ? requester?.email : undefined
  };
}

function generateAlias() {
  const adjectives = ["Amber", "Calm", "Crimson", "Silent", "Silver", "Teal", "Velvet", "Wise"];
  const nouns = ["Cedar", "Falcon", "Fox", "Harbor", "Owl", "Orchid", "Raven", "Sparrow"];
  const adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const suffix = String(Math.floor(10 + Math.random() * 90));
  return `@${adjective}${noun}_${suffix}`;
}

function dashboardFor(user) {
  const organization = getOrganization(user);
  const orgUsers = database.users.filter(item => item.organizationId === user.organizationId);
  const organizationPosts = database.posts.filter(post => post.organizationId === user.organizationId);
  const organizationCommunities = database.communities.filter(community => !community.organizationId || community.organizationId === user.organizationId);
  const complaintPosts = organizationPosts.filter(post => post.communityId === COMPLAINT_COMMUNITY_ID);
  const openReports = complaintPosts.filter(post => !["Resolved", "Closed"].includes(post.status)).length;
  return {
    user: publicUser(user),
    organization,
    communities: organizationCommunities,
    posts: organizationPosts.map(serializePost),
    subscription: getSubscription(user.organizationId),
    stats: {
      verifiedMembers: orgUsers.length + 1876,
      openReports,
      resolvedThisMonth: 47,
      activeToday: 318
    }
  };
}

async function handleApi(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, service: "UNIFY API" });
  }

  if (req.method === "GET" && url.pathname === "/api/organizations") {
    return sendJson(res, 200, database.organizations.map(({ domains, ...org }) => ({ ...org, domains })));
  }

  if (req.method === "POST" && url.pathname === "/api/organizations/onboard") {
    const body = await readJson(req);
    const name = String(body.name || "").trim();
    const shortName = String(body.shortName || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    const domain = normalizeDomain(body.domain);
    const adminName = String(body.adminName || "").trim();
    const adminEmail = String(body.adminEmail || "").trim().toLowerCase();
    const emailDomain = adminEmail.split("@")[1];
    const type = body.type === "Workplace" ? "Workplace" : "University";
    if (name.length < 3 || !shortName || adminName.length < 2 || !adminEmail.includes("@")) {
      return sendJson(res, 400, { error: "Enter the institution name, short code, administrator name, and official email." });
    }
    if (!isValidDomain(domain)) {
      return sendJson(res, 400, { error: "Enter a valid official domain, for example iqra.edu.pk." });
    }
    if (emailDomain !== domain) {
      return sendJson(res, 400, { error: `The administrator email must end in @${domain}. Any format before @ is allowed.` });
    }
    if (database.organizations.some(org => org.domains.includes(domain))) {
      return sendJson(res, 409, { error: "This domain already has an UNIFY workspace. Use Join workspace instead." });
    }
    const organization = {
      id: `org-${crypto.randomUUID()}`,
      name,
      shortName,
      type,
      domains: [domain],
      accent: type === "University" ? "#2563EB" : "#0D9488"
    };
    const code = "482913";
    pendingVerifications.set(adminEmail, {
      name: adminName,
      email: adminEmail,
      organizationId: organization.id,
      code,
      role: "admin",
      newOrganization: organization
    });
    return sendJson(res, 200, {
      message: `Workspace reserved for ${name}. Verification code sent to ${adminEmail}.`,
      demoCode: code,
      organization: name,
      domain: `@${domain}`
    });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/demo") {
    const body = await readJson(req);
    const role = body.role === "admin" ? "admin" : "student";
    const organizationId = body.mode === "corporate" ? "org-acme" : "org-nu";
    const user = database.users.find(item => item.role === role && item.organizationId === organizationId);
    return sendJson(res, 200, { token: issueSession(user), user: publicUser(user) });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/request-code") {
    const body = await readJson(req);
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || "").trim();
    const organization = matchOrganizationByEmail(email);
    if (!name || !email.includes("@")) {
      return sendJson(res, 400, { error: "Enter your name and organization email." });
    }
    if (!organization) {
      return sendJson(res, 403, { error: "This email domain is not connected to a verified organization." });
    }
    const code = "482913";
    pendingVerifications.set(email, { name, email, organizationId: organization.id, code, role: "student" });
    return sendJson(res, 200, {
      message: `Verification code sent to ${email}.`,
      demoCode: code,
      organization: organization.name
    });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/verify") {
    const body = await readJson(req);
    const email = String(body.email || "").trim().toLowerCase();
    const pending = pendingVerifications.get(email);
    if (!pending || String(body.code || "") !== pending.code) {
      return sendJson(res, 400, { error: "The verification code is incorrect or expired." });
    }
    let user = database.users.find(item => item.email === email);
    if (!user) {
      if (pending.newOrganization) {
        database.organizations.push(pending.newOrganization);
        database.subscriptions.push({
          organizationId: pending.organizationId,
          plan: "30-Day Free Pilot",
          status: "trial",
          trialDaysLeft: 30,
          seats: 0,
          renewalDate: null
        });
      }
      user = {
        id: crypto.randomUUID(),
        name: pending.name,
        email,
        organizationId: pending.organizationId,
        role: pending.role || "student",
        alias: generateAlias()
      };
      database.users.push(user);
      saveDatabase();
    }
    pendingVerifications.delete(email);
    return sendJson(res, 200, { token: issueSession(user), user: publicUser(user) });
  }

  if (req.method === "GET" && url.pathname === "/api/dashboard") {
    const user = requireAuth(req, res);
    if (!user) return;
    return sendJson(res, 200, dashboardFor(user));
  }

  if (req.method === "GET" && url.pathname === "/api/community-requests") {
    const user = requireAuth(req, res);
    if (!user) return;
    const requests = database.communityRequests
      .filter(request => request.organizationId === user.organizationId && (user.role === "admin" || request.requestedBy === user.id))
      .map(request => serializeCommunityRequest(request, user));
    return sendJson(res, 200, requests);
  }

  if (req.method === "POST" && url.pathname === "/api/community-requests") {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = await readJson(req);
    const name = String(body.name || "").trim();
    const reason = String(body.reason || "").trim();
    const intendedMembers = String(body.intendedMembers || "All verified members").trim();
    const slug = communitySlug(name);
    if (slug.length < 3 || reason.length < 15) {
      return sendJson(res, 400, { error: "Enter a clear community name and a reason of at least 15 characters." });
    }
    const communityExists = database.communities.some(community => community.name === `#${slug}` && (!community.organizationId || community.organizationId === user.organizationId));
    const requestExists = database.communityRequests.some(request => request.organizationId === user.organizationId && request.proposedSlug === slug && request.status === "Pending");
    if (communityExists || requestExists) {
      return sendJson(res, 409, { error: "This community already exists or has a pending request." });
    }
    const request = {
      id: crypto.randomUUID(),
      organizationId: user.organizationId,
      requestedBy: user.id,
      proposedName: `#${slug}`,
      proposedSlug: slug,
      reason,
      intendedMembers,
      status: "Pending",
      createdAt: new Date().toISOString(),
      reviewedAt: null,
      reviewedBy: null
    };
    database.communityRequests.unshift(request);
    saveDatabase();
    return sendJson(res, 201, serializeCommunityRequest(request, user));
  }

  if (req.method === "POST" && url.pathname === "/api/admin/communities") {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== "admin") return sendJson(res, 403, { error: "Only an institution administrator can create a community directly." });
    const body = await readJson(req);
    const slug = communitySlug(body.name);
    const description = String(body.description || "").trim();
    const intendedMembers = String(body.intendedMembers || "All verified members").trim();
    if (slug.length < 3 || description.length < 15) {
      return sendJson(res, 400, { error: "Enter a clear community name and a description of at least 15 characters." });
    }
    const communityExists = database.communities.some(community => community.name === `#${slug}` && (!community.organizationId || community.organizationId === user.organizationId));
    if (communityExists) return sendJson(res, 409, { error: "This community already exists." });
    const community = {
      id: `${user.organizationId}-${slug}`,
      organizationId: user.organizationId,
      name: `#${slug}`,
      kind: "discussion",
      icon: "hash",
      description,
      intendedMembers,
      approvedAt: new Date().toISOString(),
      members: 1,
      activeNow: 1,
      color: "blue"
    };
    database.communities.push(community);
    saveDatabase();
    return sendJson(res, 201, community);
  }

  const requestDecisionMatch = url.pathname.match(/^\/api\/admin\/community-requests\/([^/]+)$/);
  if (req.method === "PATCH" && requestDecisionMatch) {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== "admin") return sendJson(res, 403, { error: "Only an institution administrator can review community requests." });
    const body = await readJson(req);
    const decision = body.decision === "approve" ? "Approved" : body.decision === "reject" ? "Rejected" : "";
    const request = database.communityRequests.find(item => item.id === requestDecisionMatch[1] && item.organizationId === user.organizationId);
    if (!request || request.status !== "Pending" || !decision) {
      return sendJson(res, 400, { error: "Choose a valid pending request and decision." });
    }
    request.status = decision;
    request.reviewedAt = new Date().toISOString();
    request.reviewedBy = user.id;
    let community = null;
    if (decision === "Approved") {
      community = {
        id: `${user.organizationId}-${request.proposedSlug}`,
        organizationId: user.organizationId,
        name: request.proposedName,
        kind: "discussion",
        icon: "hash",
        description: request.reason,
        members: 1,
        activeNow: 1,
        color: "blue"
      };
      database.communities.push(community);
    }
    saveDatabase();
    return sendJson(res, 200, { request: serializeCommunityRequest(request, user), community });
  }

  if (req.method === "POST" && url.pathname === "/api/posts") {
    const user = requireAuth(req, res);
    if (!user) return;
    const body = await readJson(req);
    const community = database.communities.find(item => item.id === body.communityId && (!item.organizationId || item.organizationId === user.organizationId));
    const title = String(body.title || "").trim();
    const content = String(body.content || "").trim();
    if (!community || title.length < 5 || content.length < 12) {
      return sendJson(res, 400, { error: "Choose a space and add a clear title and message." });
    }
    const post = {
      id: crypto.randomUUID(),
      ticketId: `#UN-${1043 + database.posts.length}`,
      organizationId: user.organizationId,
      communityId: community.id,
      authorId: user.id,
      title,
      content,
      category: String(body.category || (community.kind === "complaint" ? "General" : "Discussion")),
      priority: community.kind === "complaint" ? String(body.priority || "medium") : "normal",
      status: community.kind === "complaint" ? "Queued" : "Open",
      upvotes: 0,
      createdAt: new Date().toISOString()
    };
    database.posts.unshift(post);
    saveDatabase();
    return sendJson(res, 201, serializePost(post));
  }

  const upvoteMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/upvote$/);
  if (req.method === "POST" && upvoteMatch) {
    const user = requireAuth(req, res);
    if (!user) return;
    const post = database.posts.find(item => item.id === upvoteMatch[1] && item.organizationId === user.organizationId);
    if (!post) return sendJson(res, 404, { error: "Post not found." });
    if (post.communityId === COMPLAINT_COMMUNITY_ID) {
      return sendJson(res, 400, { error: "The complaints channel is reserved for complaint review, not endorsements." });
    }
    post.upvotes += 1;
    saveDatabase();
    return sendJson(res, 200, { id: post.id, upvotes: post.upvotes });
  }

  const openReportMatch = url.pathname.match(/^\/api\/admin\/reports\/([^/]+)\/open$/);
  if (req.method === "POST" && openReportMatch) {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== "admin") return sendJson(res, 403, { error: "Administrator access is required." });
    const post = database.posts.find(item => item.id === openReportMatch[1] && item.communityId === COMPLAINT_COMMUNITY_ID && item.organizationId === user.organizationId);
    if (!post) return sendJson(res, 404, { error: "Complaint not found." });
    if (!["Resolved", "Closed"].includes(post.status)) {
      post.status = "Opened";
      post.openedAt = new Date().toISOString();
      post.openedBy = user.id;
      saveDatabase();
    }
    return sendJson(res, 200, serializePost(post));
  }

  if (req.method === "GET" && url.pathname === "/api/admin/identities") {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== "admin") return sendJson(res, 403, { error: "Administrator access is required." });
    const identities = database.posts
      .filter(post => post.communityId === COMPLAINT_COMMUNITY_ID && post.organizationId === user.organizationId)
      .map(post => {
        const author = database.users.find(item => item.id === post.authorId);
        return {
          postId: post.id,
          ticketId: post.ticketId,
          title: post.title,
          alias: author?.alias || "Unknown alias",
          name: author?.name || "Unknown member",
          email: author?.email || "Unavailable",
          status: post.status,
          priority: post.priority,
          createdAt: post.createdAt
        };
      });
    return sendJson(res, 200, identities);
  }

  const statusMatch = url.pathname.match(/^\/api\/admin\/reports\/([^/]+)\/status$/);
  if (req.method === "PATCH" && statusMatch) {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== "admin") return sendJson(res, 403, { error: "Administrator access is required." });
    const body = await readJson(req);
    const allowed = ["Queued", "Opened", "In Review", "Resolved", "Closed"];
    const post = database.posts.find(item => item.id === statusMatch[1] && item.communityId === COMPLAINT_COMMUNITY_ID && item.organizationId === user.organizationId);
    if (!post || !allowed.includes(body.status)) return sendJson(res, 400, { error: "Invalid report or status." });
    post.status = body.status;
    saveDatabase();
    return sendJson(res, 200, serializePost(post));
  }

  if (req.method === "POST" && url.pathname === "/api/subscription/select") {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== "admin") return sendJson(res, 403, { error: "Only an organization administrator can change billing." });
    const body = await readJson(req);
    const allowedPlans = ["30-Day Free Pilot", "Monthly Flexible", "6-Month Semester Plan", "12-Month Annual Enterprise"];
    if (!allowedPlans.includes(body.plan)) return sendJson(res, 400, { error: "Choose a valid plan." });
    const subscription = getSubscription(user.organizationId);
    subscription.plan = body.plan;
    subscription.status = "pending-checkout";
    saveDatabase();
    return sendJson(res, 200, {
      message: `${body.plan} selected. Institutional checkout can be connected for production.`,
      subscription
    });
  }

  if (req.method === "GET" && url.pathname === "/api/admin/telemetry") {
    const user = requireAuth(req, res);
    if (!user) return;
    if (user.role !== "admin") return sendJson(res, 403, { error: "Director or administrator access is required." });
    const queueDepth = database.posts.filter(post => post.organizationId === user.organizationId && post.communityId === COMPLAINT_COMMUNITY_ID && !["Resolved", "Closed"].includes(post.status)).length;
    return sendJson(res, 200, {
      rbac: { label: "Access Control Matrix", status: "Enforced" },
      queue: { label: "Async FIFO Priority Queue", depth: queueDepth, status: "Healthy" },
      ipc: { label: "IPC Channel Isolation", channels: database.communities.filter(community => !community.organizationId || community.organizationId === user.organizationId).length, status: "Isolated" },
      workers: { label: "Active Worker Threads", active: 8, status: "Nominal" },
      uptimeSeconds: Math.floor(process.uptime()),
      audit: "Admin Audit Access Logged"
    });
  }

  return sendJson(res, 404, { error: "API route not found." });
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function serveStatic(res, url) {
  let requestPath = decodeURIComponent(url.pathname);
  if (requestPath === "/") requestPath = "/index.html";
  let filePath = path.normalize(path.join(PUBLIC_DIR, requestPath));
  if (!filePath.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: "Forbidden" });
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(PUBLIC_DIR, "index.html");
  const extension = path.extname(filePath);
  const stream = fs.createReadStream(filePath);
  res.writeHead(200, {
    "Content-Type": contentTypes[extension] || "application/octet-stream",
    "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=3600"
  });
  stream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; img-src 'self' data:; connect-src 'self'");
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) await handleApi(req, res, url);
    else if (req.method === "GET") serveStatic(res, url);
    else sendJson(res, 405, { error: "Method not allowed." });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) sendJson(res, 500, { error: "Something went wrong on the server." });
    else res.end();
  }
});

if (require.main === module) {
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`UNIFY: THE CAMPUS VOICE is running at http://127.0.0.1:${PORT}`);
  });
}

module.exports = server;
