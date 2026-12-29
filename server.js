const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { AsyncLocalStorage } = require("node:async_hooks");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const DB_PATH = path.resolve(process.env.DATA_FILE || path.join(__dirname, "data", "db.json"));
const requestState = new AsyncLocalStorage();
const SCHEMA_VERSION = 5;
const COMPLAINT_COMMUNITY_ID = "complaints-box";
const IQRA_DOMAIN = "iqra.edu.pk";
// Match the saved administrator's normalized address without publishing the student ID.
const IQRA_ADMIN_EMAIL_SHA256 = "f7b877fe9bdbee8d84678c40f5f2e8ea00b1d22ce35b3c74f796e3316cf395b1";
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_REQUEST_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_REQUESTS_PER_WINDOW = 5;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const DEMO_AUTH_ENABLED = require.main === module && process.env.NODE_ENV !== "production" && process.env.ALLOW_DEMO_AUTH === "true";
const approvedAdminEmails = new Set(
  (process.env.APPROVED_ADMIN_EMAILS || "").split(",").map(normalizeEmail).filter(Boolean)
);
const workspaceOwnerEmails = new Set(
  (process.env.WORKSPACE_OWNER_EMAILS || "").split(",").map(normalizeEmail).filter(Boolean)
);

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
  ]
};

function cloneSeed() {
  return JSON.parse(JSON.stringify(seedData));
}

function migrateDatabase(stored) {
  if (!stored || !Array.isArray(stored.organizations) || !Array.isArray(stored.users)) return cloneSeed();
  return {
    schemaVersion: SCHEMA_VERSION,
    organizations: stored.organizations,
    users: stored.users,
    communities: Array.isArray(stored.communities) ? stored.communities : cloneSeed().communities,
    communityRequests: Array.isArray(stored.communityRequests) ? stored.communityRequests : [],
    posts: Array.isArray(stored.posts) ? stored.posts : []
  };
}

function loadDatabase() {
  try {
    const stored = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    return migrateDatabase(stored);
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read database:", error.message);
    return cloneSeed();
  }
}

let localState;

function saveDatabase() {
  const state = requestState.getStore();
  if (state.persistent) return;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(state.database, null, 2));
}

function apiState(snapshot = {}) {
  const now = Date.now();
  return {
    database: migrateDatabase(snapshot.database),
    sessions: new Map((snapshot.sessions || []).filter(([, session]) => session.expiresAt > now)),
    pendingVerifications: new Map((snapshot.pendingVerifications || []).filter(([, challenge]) => challenge.expiresAt > now)),
    verificationRateLimits: new Map((snapshot.verificationRateLimits || [])
      .filter(([, timestamps]) => timestamps.some(timestamp => now - timestamp < OTP_REQUEST_WINDOW_MS)))
  };
}

function snapshotOf(state) {
  return {
    database: state.database,
    sessions: [...state.sessions],
    pendingVerifications: [...state.pendingVerifications],
    verificationRateLimits: [...state.verificationRateLimits]
  };
}

function restoreWorkspace(database, restoreJson) {
  if (!restoreJson) return;
  const { organization, user } = JSON.parse(restoreJson);
  if (!organization?.id || !organization.name || !organization.shortName
    || !Array.isArray(organization.domains) || organization.domains.length === 0
    || !organization.domains.every(isValidDomain) || !user?.id || !user.name || !user.alias
    || user.organizationId !== organization.id) {
    throw new Error("UNIFY_WORKSPACE_RESTORE needs a saved organization and matching user.");
  }
  const email = normalizeEmail(user.email);
  if (!organization.domains.includes(emailDomain(email))) {
    throw new Error("The restored user email must belong to the restored workspace.");
  }

  const existingOrg = database.organizations.find(item => item.domains.includes(emailDomain(email)));
  const organizationId = existingOrg?.id || organization.id;
  if (database.users.some(item => item.organizationId === organizationId && normalizeEmail(item.email) === email)) return;
  if (database.users.some(item => item.id === user.id)
    || (!existingOrg && database.organizations.some(item =>
      item.id === organization.id || item.domains.some(domain => organization.domains.includes(domain))))) {
    throw new Error("The workspace restore conflicts with an existing record.");
  }
  if (!existingOrg) database.organizations.push(organization);
  database.users.push({ ...user, email, organizationId });
}

async function runWithPersistentState(store, invoke, restoreJson) {
  const key = "workspace-state";
  const entry = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
  if (entry && (!entry.etag || !Array.isArray(entry.data?.database?.organizations)
    || !Array.isArray(entry.data?.database?.users))) {
    throw new Error("The workspace store returned an invalid snapshot.");
  }
  const state = apiState(entry?.data);
  state.persistent = true;
  const original = JSON.stringify(snapshotOf(state));
  restoreWorkspace(state.database, restoreJson);
  const result = await requestState.run(state, invoke);
  if (result.statusCode >= 500) return result;
  const updated = JSON.stringify(snapshotOf(state));
  if (updated !== original) {
    const options = entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true };
    const { modified } = await store.set(key, updated, options);
    if (!modified) {
      return {
        statusCode: 409,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        body: JSON.stringify({ error: "This workspace just changed. Try your last action again." })
      };
    }
  }
  return result;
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

function isAdminEmail(organization, email) {
  // Never trust a stored legacy role, the submitted name, or the format of an ID for admin access.
  if (!organization?.domains.includes(emailDomain(email))) return false;
  return organization.domains.includes(IQRA_DOMAIN)
    ? crypto.createHash("sha256").update(email).digest("hex") === IQRA_ADMIN_EMAIL_SHA256
    : approvedAdminEmails.has(email) || workspaceOwnerEmails.has(email);
}

function publicUser(user) {
  const email = normalizeEmail(user.email);
  const organization = getOrganization(user);
  const isIqra = organization?.domains.includes(IQRA_DOMAIN);
  const isAdmin = isAdminEmail(organization, email);
  const memberRole = isIqra && !email.split("@")[0].includes(".") ? "member" : "student";
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: isAdmin ? "admin" : memberRole,
    isOwner: Boolean(isAdmin && workspaceOwnerEmails.has(email)),
    alias: user.alias,
    organizationId: user.organizationId
  };
}

function sessionKey(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return crypto.createHash("sha256").update(token).digest("hex");
}

function getAuthenticatedUser(req) {
  const { database, sessions } = requestState.getStore();
  const session = sessions.get(sessionKey(req));
  const user = session?.expiresAt > Date.now() && database.users.find(item => item.id === session.userId);
  return user && !user.disabledAt ? publicUser(user) : null;
}

function issueSession(user) {
  const { sessions } = requestState.getStore();
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(crypto.createHash("sha256").update(token).digest("hex"), {
    userId: user.id,
    expiresAt: Date.now() + SESSION_TTL_MS
  });
  return token;
}

function revokeAccountAccess(user) {
  const { pendingVerifications, sessions } = requestState.getStore();
  pendingVerifications.delete(normalizeEmail(user.email));
  for (const [token, session] of sessions) {
    if (session.userId === user.id) sessions.delete(token);
  }
}

function authorAlias(userId) {
  const { database } = requestState.getStore();
  return database.users.find(user => user.id === userId)?.alias || "Anonymous member";
}

function serializePost(post, viewer) {
  const { authorId, organizationId, openedBy, endorsedBy = [], ...details } = post;
  return {
    ...details,
    author: authorAlias(authorId),
    isMine: authorId === viewer.id,
    endorsed: endorsedBy.includes(viewer.id)
  };
}

function getOrganization(user) {
  const { database } = requestState.getStore();
  return database.organizations.find(org => org.id === user.organizationId);
}

function requireAuth(req, res) {
  const user = getAuthenticatedUser(req);
  if (!user) sendJson(res, 401, { error: "Please sign in to continue." });
  return user;
}

function matchOrganizationByEmail(email) {
  const { database } = requestState.getStore();
  const domain = emailDomain(email);
  return database.organizations.find(org => org.domains.includes(domain));
}

function findUserByEmail(organizationId, email) {
  const { database } = requestState.getStore();
  return database.users.find(user => user.organizationId === organizationId && normalizeEmail(user.email) === email);
}

function memberSignupError(organization, type, email) {
  const { database } = requestState.getStore();
  const label = type === "Workplace" ? "workplace" : "university";
  if (organization && organization.type !== type) {
    return { status: 403, error: `This email belongs to a different organization type. Select ${organization.type}.` };
  }
  const hasAdmin = organization && database.users.some(account =>
    account.organizationId === organization.id && !account.disabledAt
    && isAdminEmail(organization, normalizeEmail(account.email)));
  if (!hasAdmin) {
    return { status: 403, error: `No admin account has been set up for this ${label} yet. Ask your administrator to complete Admin sign up first.` };
  }
  if (findUserByEmail(organization.id, email)) {
    return { status: 409, error: "This email already has an account. Use Log in." };
  }
  if (isAdminEmail(organization, email)) {
    return { status: 403, error: "Use Admin sign up for this administrator email." };
  }
  return null;
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function emailDomain(email) {
  const match = email.match(/^[^\s@,;<>"\\.]+(?:\.[^\s@,;<>"\\.]+)*@([a-z0-9.-]+)$/);
  return match?.[1] || "";
}

function normalizeDomain(value) {
  return String(value || "").trim().toLowerCase().replace(/^@/, "");
}

function isValidDomain(domain) {
  return /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain);
}

function secureEquals(value, expected) {
  const left = Buffer.from(String(value || ""));
  const right = Buffer.from(String(expected || ""));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function verificationDigest(email, code) {
  return crypto.createHash("sha256").update(`${email}:${code}`).digest("hex");
}

function makeVerification(email, details) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  return {
    code,
    record: {
      ...details,
      email,
      codeDigest: verificationDigest(email, code),
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0
    }
  };
}

function checkVerificationRate(email) {
  const { verificationRateLimits } = requestState.getStore();
  const now = Date.now();
  const recent = (verificationRateLimits.get(email) || []).filter(timestamp => now - timestamp < OTP_REQUEST_WINDOW_MS);
  if (recent.length >= OTP_MAX_REQUESTS_PER_WINDOW) return false;
  recent.push(now);
  verificationRateLimits.set(email, recent);
  return true;
}

async function deliverVerificationCode(email, code) {
  if (DEMO_AUTH_ENABLED) return { demoCode: code };
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_FROM_EMAIL;
  if (!apiKey || !from) {
    throw new Error("Email verification is not configured. Set RESEND_API_KEY and AUTH_FROM_EMAIL.");
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Your UNIFY verification code",
      text: `Your UNIFY verification code is ${code}. It expires in 10 minutes and can be used once.`
    })
  });
  if (!response.ok) {
    const providerError = await response.text().catch(() => "");
    console.error("Could not send verification email:", response.status, providerError.slice(0, 300));
    throw new Error("The verification email could not be sent. Please try again shortly.");
  }
  return {};
}

async function createAndSendVerification(email, details) {
  const { pendingVerifications } = requestState.getStore();
  if (!checkVerificationRate(email)) {
    const error = new Error("Too many verification requests. Please wait 15 minutes and try again.");
    error.status = 429;
    throw error;
  }
  const verification = makeVerification(email, details);
  const delivery = await deliverVerificationCode(email, verification.code);
  pendingVerifications.set(email, verification.record);
  return delivery;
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
  const { database } = requestState.getStore();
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

function accountForReview(user) {
  const { id, name, email, role, isOwner } = publicUser(user);
  return {
    id,
    name,
    email,
    role,
    isOwner,
    wasLegacyAdmin: role !== "admin" && user.role === "admin",
    createdAt: user.createdAt || null,
    emailVerifiedAt: user.emailVerifiedAt || null,
    disabledAt: user.disabledAt || null
  };
}

function dashboardFor(user) {
  const { database } = requestState.getStore();
  const organization = getOrganization(user);
  const orgUsers = database.users.filter(item => item.organizationId === user.organizationId && !item.disabledAt);
  const organizationPosts = database.posts.filter(post => post.organizationId === user.organizationId);
  const organizationCommunities = database.communities.filter(community => !community.organizationId || community.organizationId === user.organizationId);
  const complaintPosts = organizationPosts.filter(post => post.communityId === COMPLAINT_COMMUNITY_ID);
  const openReports = complaintPosts.filter(post => !["Resolved", "Closed"].includes(post.status)).length;
  return {
    user,
    organization,
    communities: organizationCommunities,
    posts: organizationPosts.map(post => serializePost(post, user)),
    stats: {
      verifiedMembers: orgUsers.length + 1876,
      openReports,
      resolvedThisMonth: 47,
      activeToday: 318
    }
  };
}

async function handleApi(req, res, url) {
  const { database, pendingVerifications, sessions } = requestState.getStore();
  // Prefer an existing or restored workspace, including its original account and post IDs.
  if (!database.organizations.some(org => org.domains.includes(IQRA_DOMAIN))) {
    database.organizations.push({
      id: "org-iqra", name: "Iqra University", shortName: "IU", type: "University",
      domains: [IQRA_DOMAIN], accent: "#2563EB"
    });
  }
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
    const memberDomain = normalizeDomain(body.memberDomain);
    const adminName = String(body.adminName || "").trim();
    const adminEmail = normalizeEmail(body.adminEmail);
    const adminEmailDomain = emailDomain(adminEmail);
    const type = body.type === "Workplace" ? "Workplace" : "University";
    if (name.length < 3 || !shortName || adminName.length < 2 || !adminEmailDomain) {
      return sendJson(res, 400, { error: "Enter the institution name, short code, administrator name, and official email." });
    }
    if (!isValidDomain(domain)) {
      return sendJson(res, 400, { error: "Enter the official email domain, such as university.edu." });
    }
    if (adminEmailDomain !== domain) {
      return sendJson(res, 400, { error: `The administrator email must end in @${domain}. Any format before @ is allowed.` });
    }
    if (memberDomain && memberDomain !== domain && (!isValidDomain(memberDomain) || !memberDomain.endsWith(`.${domain}`))) {
      return sendJson(res, 400, { error: `Use a subdomain of ${domain} for members, or leave it blank.` });
    }
    const existing = matchOrganizationByEmail(adminEmail);
    const organization = existing || {
      id: `org-${crypto.randomUUID()}`,
      name,
      shortName,
      type,
      domains: memberDomain && memberDomain !== domain ? [domain, memberDomain] : [domain],
      accent: type === "University" ? "#2563EB" : "#0D9488"
    };
    if (!isAdminEmail(organization, adminEmail)) {
      return sendJson(res, 403, { error: "Use an administrator email approved by your institution and added by the UNIFY operator." });
    }
    if (existing && findUserByEmail(existing.id, adminEmail)) {
      return sendJson(res, 409, { error: "This administrator account already exists. Use Log in." });
    }
    if (existing && (existing.type !== type || existing.domains[0] !== domain
      || (memberDomain && !existing.domains.includes(memberDomain)))) {
      return sendJson(res, 409, { error: "Use the registered workspace type and email domains for this administrator." });
    }
    if (!existing && memberDomain && database.organizations.some(org => org.domains.includes(memberDomain))) {
      return sendJson(res, 409, { error: "This member email domain already belongs to another workspace." });
    }
    let delivery;
    try {
      delivery = await createAndSendVerification(adminEmail, {
        intent: "admin",
        name: adminName,
        organizationId: organization.id,
        newOrganization: existing ? undefined : organization
      });
    } catch (error) {
      return sendJson(res, error.status || 503, { error: error.message });
    }
    return sendJson(res, 200, {
      message: `Verify your administrator email for ${organization.name}. Check your inbox for a code.`,
      ...delivery,
      organization: organization.name,
      domain: `@${domain}`
    });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/request-code") {
    const body = await readJson(req);
    const intent = body.intent ?? "login";
    const email = normalizeEmail(body.email);
    const name = String(body.name || "").trim();
    const organization = matchOrganizationByEmail(email);
    if (!["login", "signup"].includes(intent) || !isValidDomain(emailDomain(email))) {
      return sendJson(res, 400, { error: "Enter a valid university or workplace email." });
    }
    if (intent === "signup") {
      if (!name || !["University", "Workplace"].includes(body.type)) {
        return sendJson(res, 400, { error: "Enter your name and choose University or Workplace." });
      }
      const issue = memberSignupError(organization, body.type, email);
      if (issue) return sendJson(res, issue.status, { error: issue.error });
    } else if (!organization || !findUserByEmail(organization.id, email)) {
      return sendJson(res, 404, { error: "No account found. Choose Member sign up or Admin sign up to get started." });
    }
    const confirmation = {
      message: "Check your inbox for a verification code.",
      organization: organization.name
    };
    if (findUserByEmail(organization.id, email)?.disabledAt) {
      return sendJson(res, 200, confirmation);
    }
    let delivery;
    try {
      delivery = await createAndSendVerification(email, {
        intent,
        type: organization.type,
        name,
        organizationId: organization.id
      });
    } catch (error) {
      return sendJson(res, error.status || 503, { error: error.message });
    }
    return sendJson(res, 200, {
      ...confirmation,
      ...delivery
    });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/verify") {
    const body = await readJson(req);
    const email = normalizeEmail(body.email);
    const pending = pendingVerifications.get(email);
    if (!pending || pending.expiresAt <= Date.now()) {
      pendingVerifications.delete(email);
      return sendJson(res, 400, { error: "The verification code is incorrect or expired." });
    }
    pending.attempts += 1;
    const submittedDigest = verificationDigest(email, String(body.code || ""));
    if (!secureEquals(submittedDigest, pending.codeDigest)) {
      if (pending.attempts >= OTP_MAX_ATTEMPTS) pendingVerifications.delete(email);
      return sendJson(res, 400, { error: "The verification code is incorrect or expired." });
    }
    pendingVerifications.delete(email);
    let user = findUserByEmail(pending.organizationId, email);
    if (user?.disabledAt) {
      return sendJson(res, 400, { error: "The verification code is incorrect or expired." });
    }
    // Recheck the server-side challenge before creating an account. Never accept a role or workspace from the verification form.
    const organization = pending.newOrganization || matchOrganizationByEmail(email);
    if (!organization || organization.id !== pending.organizationId) {
      return sendJson(res, 409, { error: "This workspace has changed. Request a new code." });
    }
    if (pending.intent === "signup") {
      const issue = memberSignupError(organization, pending.type, email);
      if (issue) return sendJson(res, issue.status, { error: issue.error });
    } else if (pending.intent === "admin") {
      if (!isAdminEmail(organization, email)) {
        return sendJson(res, 403, { error: "This administrator email is no longer approved." });
      }
      if (pending.newOrganization && database.organizations.some(org =>
        org.domains.some(domain => organization.domains.includes(domain)))) {
        return sendJson(res, 409, { error: "This email domain now belongs to an existing workspace. Start again." });
      }
    } else if (!user) {
      return sendJson(res, 400, { error: "Choose the appropriate sign up option and request a new code." });
    }
    if (!user) {
      if (pending.newOrganization) database.organizations.push(organization);
      user = {
        id: crypto.randomUUID(),
        name: pending.name,
        email,
        organizationId: pending.organizationId,
        alias: generateAlias(),
        createdAt: new Date().toISOString()
      };
      if (!DEMO_AUTH_ENABLED) user.emailVerifiedAt = user.createdAt;
      database.users.push(user);
      saveDatabase();
    } else if (!DEMO_AUTH_ENABLED && !user.emailVerifiedAt) {
      user.emailVerifiedAt = new Date().toISOString();
      saveDatabase();
    }
    return sendJson(res, 200, { token: issueSession(user), user: publicUser(user) });
  }

  if (req.method === "POST" && url.pathname === "/api/auth/logout") {
    sessions.delete(sessionKey(req));
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && url.pathname === "/api/dashboard") {
    const user = requireAuth(req, res);
    if (!user) return;
    return sendJson(res, 200, dashboardFor(user));
  }

  const accountMatch = url.pathname.match(/^\/api\/owner\/accounts\/([^/]+)$/);
  const isAccountList = req.method === "GET" && url.pathname === "/api/owner/accounts";
  if (isAccountList || (req.method === "PATCH" && accountMatch)) {
    const owner = requireAuth(req, res);
    if (!owner) return;
    if (!owner.isOwner) return sendJson(res, 403, { error: "Only your workspace owner can manage accounts." });
    const organization = getOrganization(owner);
    const belongsToWorkspace = account => account.organizationId === owner.organizationId
      && organization.domains.includes(emailDomain(normalizeEmail(account.email)));
    if (isAccountList) {
      const accounts = database.users.filter(belongsToWorkspace).map(accountForReview);
      accounts.sort((left, right) => Number(right.wasLegacyAdmin) - Number(left.wasLegacyAdmin)
        || left.email.localeCompare(right.email));
      return sendJson(res, 200, accounts);
    }

    const { disabled } = await readJson(req);
    if (typeof disabled !== "boolean") return sendJson(res, 400, { error: "Choose whether to remove or restore access." });
    const index = database.users.findIndex(account => account.id === accountMatch[1] && belongsToWorkspace(account));
    if (index === -1) return sendJson(res, 404, { error: "Account not found in this workspace." });
    const account = database.users[index];
    if (disabled && publicUser(account).role === "admin") {
      return sendJson(res, 403, { error: "Only member accounts can be removed here." });
    }
    if (Boolean(account.disabledAt) === disabled) return sendJson(res, 200, accountForReview(account));

    const updated = {
      ...account,
      disabledAt: disabled ? new Date().toISOString() : null,
      disabledBy: disabled ? owner.id : null
    };
    database.users[index] = updated;
    try {
      saveDatabase();
    } catch (error) {
      database.users[index] = account;
      throw error;
    }
    if (disabled) revokeAccountAccess(updated);
    return sendJson(res, 200, accountForReview(updated));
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
    return sendJson(res, 201, serializePost(post, user));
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
    // Older posts only recorded totals. Preserve those counts as endorsements are added.
    post.endorsedBy ??= [];
    if (!post.endorsedBy.includes(user.id)) {
      post.endorsedBy.push(user.id);
      post.upvotes += 1;
      try {
        saveDatabase();
      } catch (error) {
        post.endorsedBy.pop();
        post.upvotes -= 1;
        throw error;
      }
    }
    return sendJson(res, 200, { id: post.id, upvotes: post.upvotes, endorsed: true });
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
    return sendJson(res, 200, serializePost(post, user));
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
    return sendJson(res, 200, serializePost(post, user));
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
    if (url.pathname.startsWith("/api/")) {
      if (requestState.getStore()) await handleApi(req, res, url);
      else {
        localState ||= apiState({ database: loadDatabase() });
        await requestState.run(localState, () => handleApi(req, res, url));
      }
    } else if (req.method === "GET") serveStatic(res, url);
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
module.exports.runWithPersistentState = runWithPersistentState;
