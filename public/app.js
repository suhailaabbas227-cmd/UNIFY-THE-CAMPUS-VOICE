const app = document.querySelector("#app");
const joinDialog = document.querySelector("#join-dialog");
const joinForm = document.querySelector("#join-form");
const organizationForm = document.querySelector("#organization-form");
const toastRegion = document.querySelector("#toast-region");

const state = {
  token: sessionStorage.getItem("unifyToken") || "",
  page: "landing",
  mode: sessionStorage.getItem("unifyMode") || "campus",
  data: null,
  view: "channel",
  selectedCommunity: "complaints-box",
  identities: [],
  telemetry: null,
  communityRequests: [],
  accessPath: "create",
  mobileMenuOpen: false
};

const terminology = {
  campus: {
    mode: "University Campus",
    badge: "@edu",
    member: "Student",
    memberLower: "student",
    admin: "Dean",
    adminLower: "dean",
    collective: "campus",
    domain: "@nu.edu.pk",
    email: "student@nu.edu.pk",
    organization: "National University"
  },
  corporate: {
    mode: "Corporate Workplace",
    badge: "@company",
    member: "Employee",
    memberLower: "employee",
    admin: "HR Director",
    adminLower: "HR director",
    collective: "workplace",
    domain: "@acme.com",
    email: "employee@acme.com",
    organization: "Acme Corporation"
  }
};

function terms() {
  return terminology[state.mode];
}

function icon(name) {
  return `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function wordmark(onDark = false) {
  return `<span class="wordmark ${onDark ? "on-dark" : ""}"><span class="wordmark-mark">U</span><strong>UNIFY</strong><span class="brand-subtitle">THE CAMPUS VOICE</span></span>`;
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatNumber(value) {
  return new Intl.NumberFormat("en", { notation: value > 9999 ? "compact" : "standard" }).format(value);
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function statusClass(status) {
  return `status-${String(status).toLowerCase().replaceAll(" ", "-")}`;
}

function toast(message, type = "success") {
  const item = document.createElement("div");
  item.className = `toast ${type === "error" ? "error" : ""}`;
  item.textContent = message;
  toastRegion.append(item);
  window.setTimeout(() => item.remove(), 3600);
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(path, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "The request could not be completed.");
  return payload;
}

async function loadDashboard() {
  state.data = await api("/api/dashboard");
  state.communityRequests = await api("/api/community-requests");
  state.mode = state.data.organization.type === "Workplace" ? "corporate" : "campus";
  sessionStorage.setItem("unifyMode", state.mode);
}

async function loadDirectorData() {
  if (state.data?.user.role !== "admin") {
    state.identities = [];
    state.telemetry = null;
    return;
  }
  const [identities, telemetry] = await Promise.all([
    api("/api/admin/identities"),
    api("/api/admin/telemetry")
  ]);
  state.identities = identities;
  state.telemetry = telemetry;
}

async function loginDemo(role = "student") {
  const result = await api("/api/auth/demo", {
    method: "POST",
    body: JSON.stringify({ role, mode: state.mode })
  });
  state.token = result.token;
  sessionStorage.setItem("unifyToken", result.token);
  await loadDashboard();
  await loadDirectorData();
  state.page = "workspace";
  state.view = "channel";
  render();
}

function modeSwitcher() {
  return `<div class="mode-switch" role="group" aria-label="Organization type">
    <button type="button" class="${state.mode === "campus" ? "active" : ""}" data-mode="campus">University Campus <span>@edu</span></button>
    <button type="button" class="${state.mode === "corporate" ? "active" : ""}" data-mode="corporate">Corporate Workplace <span>@company</span></button>
  </div>`;
}

function landingPriceCard(name, price, period, description, features, popular = false) {
  return `<article class="price-card ${popular ? "popular" : ""}">
    ${popular ? `<span class="popular-label">Most popular</span>` : ""}
    <h3>${name}</h3>
    <div class="price">${price}<small>${period}</small></div>
    <p>${description}</p>
    <ul class="feature-list">${features.map(feature => `<li>${icon("check")}<span>${feature}</span></li>`).join("")}</ul>
    <button class="button ${popular ? "button-primary" : "button-secondary"}" type="button" data-create-workspace>${name === "30-Day Free Pilot" ? "Admin: start free pilot" : "Request institutional quote"}</button>
  </article>`;
}

function renderLegacyLanding() {
  const t = terms();
  app.className = "";
  app.innerHTML = `<div class="landing-page">
    <nav class="landing-nav" aria-label="Main navigation">
      <button class="wordmark" type="button" data-scroll="top" aria-label="UNIFY home"><span class="wordmark-mark">U</span><strong>UNIFY</strong><span class="brand-subtitle">THE CAMPUS VOICE</span></button>
      <div class="landing-links">
        <button type="button" data-scroll="how-it-works">How It Works</button>
        <button type="button" data-scroll="os-architecture">OS Architecture</button>
        <button type="button" data-scroll="pricing">Institutional Pricing</button>
      </div>
      <div class="landing-actions">
        <button class="button button-secondary" type="button" data-join-workspace>Student / Employee Login</button>
        <button class="button button-primary" type="button" data-create-workspace>Admin: Start Free Pilot</button>
      </div>
    </nav>

    <main id="main-content">
      <section class="hero" id="top">
        <div class="hero-inner">
          ${modeSwitcher()}
          <div class="hero-grid">
            <div class="hero-copy">
              <span class="section-kicker">${escapeHtml(t.mode)} intelligence layer</span>
              <h1>Verified Voices.<br><span class="accent">Protected Identities.</span><br>Zero Administrative Noise.</h1>
              <p>UNIFY creates domain-locked, pseudonymous communities where every ${t.memberLower} is verified, every identity is protected, and every concern reaches the right ${t.adminLower} without demanding another meeting.</p>
              <div class="hero-actions">
                <button class="button button-primary" type="button" data-create-workspace>Admin: Start 30-Day Pilot</button>
                <button class="button button-secondary" type="button" data-launch-demo="student">Explore ${escapeHtml(t.member)} Workspace</button>
              </div>
              <div class="hero-proof"><span>${icon("domain")} Domain-locked access</span><span>${icon("shield")} Pseudonymous by default</span><span>${icon("clock")} Asynchronous review</span></div>
            </div>
            <div class="preview-window" aria-label="Illustrative UNIFY complaint preview">
              <div class="preview-bar"><i class="preview-dot"></i><i class="preview-dot"></i><i class="preview-dot"></i><span class="preview-domain">verified ${escapeHtml(t.domain)}</span></div>
              <div class="preview-channel"><strong>#complaints-box</strong><span class="encrypted-badge">${icon("lock")} Identity encrypted</span></div>
              <article class="preview-thread">
                <div class="preview-author"><div class="alias-avatar">CO</div><div><strong>${state.mode === "campus" ? "@CrimsonOwl_89" : "@TealFox_63"}</strong><span>Verified ${escapeHtml(t.memberLower)} · 8 min ago</span></div><span class="ticket-id">#UN-1042</span></div>
                <h3>${state.mode === "campus" ? "Library access hours are inconsistent" : "Payroll policy response times are unclear"}</h3>
                <p>${state.mode === "campus" ? "The second-floor reading room has closed before the published time. Could operations confirm the schedule with evening staff?" : "The updated reimbursement policy does not specify an approval window. Could HR publish the expected response time?"}</p>
                <div class="preview-thread-footer"><span class="endorse">${icon("heart")} 84 endorsements</span><span class="category-tag">${state.mode === "campus" ? "Facilities" : "Policy"}</span><span class="status-pill status-in-review">In Review</span></div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section class="trust-row" aria-label="Platform assurances"><div class="trust-inner"><strong>Built for institutional accountability—not public social media.</strong><span class="trust-signal">${icon("shield")} Protected identity boundary</span><span class="trust-signal">${icon("key")} Role-based admin access</span><span class="trust-signal">${icon("server")} Auditable server process</span></div></section>

      <section class="landing-section" id="how-it-works">
        <div class="section-inner">
          <div class="section-heading"><span class="section-kicker">One trusted path from voice to action</span><h2>Four controls. No anonymous outsiders. No administrative chaos.</h2><p>The flow verifies institutional membership without making a member’s real identity public to peers.</p></div>
          <div class="steps-grid">
            <article class="step-card"><div class="step-top"><span class="step-icon">${icon("domain")}</span><span class="step-index">01 / VERIFY</span></div><h3>Domain Verification</h3><p>Only authenticated ${escapeHtml(t.domain)} email addresses can enter this ${escapeHtml(t.collective)} workspace.</p><span class="step-code">${escapeHtml(t.email)} → verified</span></article>
            <article class="step-card"><div class="step-top"><span class="step-icon">${icon("key")}</span><span class="step-index">02 / PROTECT</span></div><h3>Automatic Pseudonym Assignment</h3><p>The server generates a persistent cryptographic-style nickname. Peers never receive the real email.</p><span class="step-code">@CrimsonOwl_89</span></article>
            <article class="step-card"><div class="step-top"><span class="step-icon">${icon("hash")}</span><span class="step-index">03 / STRUCTURE</span></div><h3>Structured Communities</h3><p>Concerns and discussion stay organized in focused channels instead of disappearing into direct messages.</p><span class="step-code">#complaints-box</span></article>
            <article class="step-card"><div class="step-top"><span class="step-icon">${icon("clock")}</span><span class="step-index">04 / REVIEW</span></div><h3>Asynchronous ${escapeHtml(t.admin)} Review</h3><p>Leadership works through a prioritized queue on its own schedule. Identity audits are restricted and logged.</p><span class="step-code">queue → review → resolved</span></article>
          </div>
        </div>
      </section>

      <section class="landing-section architecture-section" id="os-architecture">
        <div class="section-inner">
          <div class="section-heading"><span class="section-kicker">Operating Systems architecture</span><h2>A privacy promise enforced at the server boundary.</h2><p>UNIFY translates core OS concepts—process isolation, scheduling, IPC, and access control—into a practical institutional communication system.</p></div>
          <div class="architecture-grid">
            <article class="arch-card">${icon("key")}<span class="mono">RBAC / ACL</span><h3>Access Control Matrix</h3><p>Member and director processes receive only the data fields their role permits.</p></article>
            <article class="arch-card">${icon("queue")}<span class="mono">FIFO + PRIORITY</span><h3>Asynchronous Message Queue</h3><p>Reports enter an ordered review queue without blocking the member’s session.</p></article>
            <article class="arch-card">${icon("server")}<span class="mono">IPC / SOCKETS</span><h3>Isolated Communication</h3><p>Browser and server exchange filtered JSON messages over HTTP sockets.</p></article>
            <article class="arch-card">${icon("cpu")}<span class="mono">THREAD POOL</span><h3>Concurrent Work</h3><p>The event loop and worker pool keep independent user requests responsive.</p></article>
          </div>
          <div class="terminal-strip"><div class="terminal-item"><span>rbac.matrix</span><strong>ENFORCED</strong></div><div class="terminal-item"><span>queue.strategy</span><strong>ASYNC_FIFO</strong></div><div class="terminal-item"><span>ipc.isolation</span><strong>4 CHANNELS</strong></div><div class="terminal-item"><span>workers.active</span><strong>08 NOMINAL</strong></div></div>
        </div>
      </section>

      <section class="landing-section alt" id="pricing">
        <div class="section-inner">
          <div class="section-heading"><span class="section-kicker">Institutional B2B pricing</span><h2>Paid by the organization. Free for every verified voice.</h2><p>Start with one complete month, validate participation and response quality, then select the institutional term that fits your cycle.</p></div>
          <div class="pricing-grid">
            ${landingPriceCard("30-Day Free Pilot", "$0", " / 1 month", "A complete campus or office trial before any institutional commitment.", ["Unlimited verified users", "All protected communities", "Director audit controls"])}
            ${landingPriceCard("Monthly Flexible", "Custom", " / month", "Flexible monthly billing for teams validating a new governance channel.", ["Month-to-month license", "Email-domain onboarding", "Core compliance logs"])}
            ${landingPriceCard("6-Month Semester Plan", "Preferred", " / 6 months", "A discounted semi-annual license aligned with a semester or operating cycle.", ["Everything in Monthly", "Priority onboarding", "Semester impact report"], true)}
            ${landingPriceCard("12-Month Annual Enterprise", "Best value", " / year", "Annual institutional coverage with leadership reporting and response assurance.", ["Priority SLA", "Extended compliance logs", "Annual governance review"])}
          </div>
          <p class="pricing-note">Illustrative packaging for course evaluation. Final institutional pricing requires customer discovery and compliance scoping.</p>
        </div>
      </section>

      <section class="landing-cta"><div class="cta-panel"><div><span class="section-kicker">A quieter administration starts here</span><h2>Give verified people a safer channel—and leadership a queue it can actually manage.</h2><p>Administrators fund the workspace. Verified ${escapeHtml(t.memberLower)} accounts join without an individual subscription.</p></div><button class="button button-primary" type="button" data-launch-demo="admin">Explore ${escapeHtml(t.admin)} Demo</button></div></section>
    </main>
    <footer class="landing-footer"><span>${wordmark(false)}</span><span>Verified Voices. Protected Identities. Zero Administrative Noise.</span><span class="mono">CLIENT–SERVER PROTOTYPE / 2026</span></footer>
  </div>`;
  document.title = "UNIFY: THE CAMPUS VOICE";
}

function renderLanding() {
  const t = terms();
  app.className = "";
  app.innerHTML = `<div class="landing-page simplified-landing">
    <nav class="landing-nav simplified-nav" aria-label="Main navigation">
      <button class="wordmark" type="button" data-scroll="top" aria-label="UNIFY home"><span class="wordmark-mark">U</span><strong>UNIFY</strong><span class="brand-subtitle">THE CAMPUS VOICE</span></button>
      <div class="landing-actions">
        <button class="button button-secondary" type="button" data-join-workspace>Member login</button>
        <button class="button button-primary" type="button" data-create-workspace>Admin sign up</button>
      </div>
    </nav>

    <main id="main-content" class="member-entry">
      <section class="entry-intro" id="top" aria-labelledby="entry-title">
        <p class="entry-context">Verified access for universities and workplaces</p>
        <h1 id="entry-title">Verified campus communities for protected complaints, focused discussion, and accountable administration.</h1>
        <div class="entry-actions">
          <button class="button button-primary" type="button" data-join-workspace>Sign up or log in as a member</button>
          <button class="button button-secondary" type="button" data-create-workspace>Create an institution workspace</button>
        </div>
      </section>

      <section class="member-steps" aria-labelledby="member-steps-title">
        <header class="steps-heading">
          <span>Verified membership</span>
          <h2 id="member-steps-title">Steps to become a member of a verified community</h2>
          <p>Your institution creates the workspace. Members join without an individual subscription.</p>
        </header>
        <ol class="membership-flow">
          <li>
            <span class="flow-icon">${icon("profile-color")}</span>
            <span class="flow-number">01</span>
            <div><h3>Create a simple profile</h3><p>Enter your name and choose the institution workspace you belong to.</p></div>
          </li>
          <li>
            <span class="flow-icon">${icon("email-color")}</span>
            <span class="flow-number">02</span>
            <div><h3>Use your official email</h3><p>Sign up with the university or workplace email domain registered by the administrator.</p></div>
          </li>
          <li>
            <span class="flow-icon">${icon("verified-color")}</span>
            <span class="flow-number">03</span>
            <div><h3>Verify your email</h3><p>Enter the verification code. UNIFY then assigns a protected member alias.</p></div>
          </li>
          <li>
            <span class="flow-icon">${icon("community-color")}</span>
            <span class="flow-number">04</span>
            <div><h3>Join an approved community</h3><p>Open existing communities or send a named request with a clear reason for administrator approval.</p></div>
          </li>
        </ol>
        <div class="membership-actions">
          <div><strong>Already part of an institution?</strong><span>Verify your official email and enter its approved communities.</span></div>
          <button class="button button-primary" type="button" data-join-workspace>Verify member access</button>
        </div>
        <div class="membership-actions admin-action">
          <div><strong>Setting up UNIFY for an institution?</strong><span>The verified administrator can create communities and review member requests.</span></div>
          <button class="button button-secondary" type="button" data-create-workspace>Register as administrator</button>
        </div>
      </section>
    </main>

    <footer class="landing-footer simplified-footer">
      <span>${wordmark(false)}</span>
      <span>Members request new communities. Administrators approve or create them.</span>
      <nav aria-label="Legal"><a href="/privacy.html">Privacy Policy</a><a href="/terms.html">Terms &amp; Conditions</a></nav>
    </footer>
  </div>`;
  document.title = "UNIFY: THE CAMPUS VOICE";
}

function sidebarChannel(community) {
  const isComplaint = community.kind === "complaint";
  return `<button class="channel-button ${isComplaint ? "complaint-channel" : ""} ${state.view === "channel" && state.selectedCommunity === community.id ? "active" : ""}" type="button" data-channel="${community.id}">${icon(isComplaint ? "shield" : "hash")}<span>${escapeHtml(community.name.replace("#", ""))}</span>${isComplaint ? `<i class="unread" aria-hidden="true"></i>` : ""}</button>`;
}

function workspacePlan(name, price, period, description) {
  const selected = state.data.subscription.plan === name;
  return `<article class="workspace-plan ${selected ? "selected" : ""}"><h3>${name}</h3><div class="price">${price}<small>${period}</small></div><p>${description}</p><button class="button ${selected ? "button-secondary" : "button-primary"}" type="button" data-plan="${name}">${selected ? "Current plan" : "Select plan"}</button></article>`;
}

function identityFor(postId) {
  return state.identities.find(item => item.postId === postId);
}

function postCard(post, community) {
  const identity = state.data.user.role === "admin" ? identityFor(post.id) : null;
  const isComplaint = community.kind === "complaint";
  const wasOpened = ["Opened", "Resolved", "Closed"].includes(post.status);
  return `<article class="post-card ${isComplaint ? "complaint-card" : ""} ${isComplaint && wasOpened ? "complaint-opened" : ""}" data-post-id="${post.id}">
    <div class="post-head"><div class="alias-avatar">${escapeHtml(post.author.replaceAll(/[^A-Z]/gi, "").slice(0, 2).toUpperCase())}</div><div class="post-author"><strong>${escapeHtml(post.author)}</strong><span>Verified member · ${formatDate(post.createdAt)}</span></div><span class="ticket-id">${escapeHtml(post.ticketId || "#UN-PENDING")}</span></div>
    ${identity ? `<div class="real-identity-inline">${icon("eye")} <strong>${escapeHtml(identity.name)}</strong> · <span class="mono">${escapeHtml(identity.email)}</span></div>` : ""}
    <h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.content)}</p>
    <div class="post-footer">
      ${isComplaint ? `<span class="complaint-label">${icon("shield")} Protected complaint</span>` : `<button class="endorse-button" type="button" data-upvote="${post.id}">${icon("heart")}<span>${post.upvotes} endorse</span></button>`}
      <span class="category-tag">${escapeHtml(post.category)}</span>
      ${isComplaint && state.data.user.role === "admin" && !wasOpened ? `<button class="open-complaint-button" type="button" data-open-complaint="${post.id}">${icon("eye")} Open complaint</button>` : ""}
      <span class="status-pill ${statusClass(post.status)}">${escapeHtml(post.status)}</span>
    </div>
  </article>`;
}

function channelComposer(community) {
  const complaint = community.kind === "complaint";
  return `<details class="composer">
    <summary>${icon(complaint ? "shield" : "plus")} ${complaint ? "Submit a protected concern" : `Start a thread in ${escapeHtml(community.name)}`}</summary>
    <form id="post-form" class="composer-form">
      <input type="hidden" name="communityId" value="${community.id}">
      <div class="composer-security">${icon("lock")} Posting as <span class="mono">${escapeHtml(state.data.user.alias)}</span>. ${complaint ? "Peers receive no real identity fields." : "Access is limited to verified organization members."}</div>
      <label>Title<input name="title" required minlength="5" maxlength="90" placeholder="${complaint ? "What needs institutional attention?" : "What would you like to discuss?"}"></label>
      <label>Message<textarea name="content" required minlength="12" maxlength="800" placeholder="Add clear context so others can understand and act…"></textarea></label>
      <div class="field-row"><label>Category<input name="category" maxlength="30" placeholder="${complaint ? "Facilities, policy, safety…" : "Topic"}"></label>${complaint ? `<label>Priority<select name="priority"><option value="medium">Normal</option><option value="high">Urgent</option><option value="low">Low</option></select></label>` : `<input type="hidden" name="priority" value="normal">`}</div>
      <button class="button button-primary" type="submit">${complaint ? "Submit to protected queue" : "Publish verified thread"}</button>
    </form>
  </details>`;
}

function renderChannelContent() {
  const community = state.data.communities.find(item => item.id === state.selectedCommunity) || state.data.communities[0];
  const posts = state.data.posts.filter(post => post.communityId === community.id);
  return `<div class="channel-intro"><div class="channel-icon">${icon(community.kind === "complaint" ? "shield" : "hash")}</div><div><h2>${escapeHtml(community.name)}</h2><p>${escapeHtml(community.description)}</p><span class="security-note">${icon(community.kind === "complaint" ? "lock" : "domain")} ${community.kind === "complaint" ? "Pseudonymous identities · director audit restricted" : `Verified ${escapeHtml(terms().domain)} members only`}</span></div></div>
    ${channelComposer(community)}
    <div class="feed">${posts.length ? posts.map(post => postCard(post, community)).join("") : `<article class="post-card"><h3>${community.kind === "complaint" ? "No complaints submitted" : "No discussions yet"}</h3><p>${community.kind === "complaint" ? "New protected complaints will appear in this queue." : "Start the first verified conversation in this community."}</p></article>`}</div>`;
}

function renderBillingContent() {
  return `<div class="special-view"><header class="special-header"><span class="section-kicker">Institutional license</span><h1>Plans that follow your operating cycle.</h1><p>The organization funds UNIFY after a one-month pilot. Individual students and employees never pay.</p></header><div class="workspace-plans">
    ${workspacePlan("30-Day Free Pilot", "$0", " / month", "Full institutional evaluation with unlimited verified users.")}
    ${workspacePlan("Monthly Flexible", "Custom", " / month", "Flexible institutional access with month-to-month billing.")}
    ${workspacePlan("6-Month Semester Plan", "Preferred", " / 6 months", "Discounted semi-annual coverage and an impact report.")}
    ${workspacePlan("12-Month Annual Enterprise", "Best value", " / year", "Priority SLA, extended logs, and annual governance review.")}
  </div></div>`;
}

function renderOsContent() {
  return `<div class="special-view"><header class="special-header"><span class="section-kicker">Operating Systems integration</span><h1>The server is part of the privacy model.</h1><p>UNIFY connects course concepts to real application behavior: access control, scheduling, process communication, memory, and persistence.</p></header><div class="os-grid">
    <article class="os-card"><span class="telemetry-icon">${icon("key")}</span><h3>RBAC Access Control Matrix</h3><p>Every endpoint checks the session role before returning public aliases or protected identity fields.</p><code class="os-code">member → alias only<br>director → audited identity</code></article>
    <article class="os-card"><span class="telemetry-icon">${icon("queue")}</span><h3>Asynchronous FIFO Priority Queue</h3><p>Reports can be accepted quickly, then triaged and processed independently by administrators.</p><code class="os-code">enqueue(report, priority)<br>dequeue() → review</code></article>
    <article class="os-card"><span class="telemetry-icon">${icon("server")}</span><h3>IPC and Socket Isolation</h3><p>Browser and server processes communicate over HTTP. The server filters every JSON response at the boundary.</p><code class="os-code">client ↔ HTTP socket ↔ API</code></article>
    <article class="os-card"><span class="telemetry-icon">${icon("cpu")}</span><h3>Concurrency and Worker Threads</h3><p>The event loop multiplexes requests while the runtime manages memory and delegates supported operations.</p><code class="os-code">event_loop: healthy<br>workers_active: 08</code></article>
  </div></div>`;
}

function renderRequestsContent() {
  const isAdmin = state.data.user.role === "admin";
  const pending = state.communityRequests.filter(request => request.status === "Pending");
  const history = state.communityRequests.filter(request => request.status !== "Pending");
  if (!isAdmin) {
    return `<div class="special-view"><header class="special-header"><span class="section-kicker">Admin-approved communities</span><h1>Request a new community.</h1><p>Students and employees cannot create groups directly. Explain the purpose, and your institution administrator will approve or reject the request.</p></header>
      <form id="community-request-form" class="request-form">
        <label>Proposed community name<input name="name" required maxlength="50" placeholder="e.g. computer-science-society"></label>
        <label>Why is this community needed?<textarea name="reason" required minlength="15" maxlength="400" placeholder="Explain the purpose, expected discussions, and value to the institution…"></textarea></label>
        <label>Who should participate?<input name="intendedMembers" maxlength="100" placeholder="e.g. CS students and faculty"></label>
        <div class="request-policy">${icon("shield")} Submission creates a request only. The community appears after administrator approval.</div>
        <button class="button button-primary" type="submit">Send request to admin</button>
      </form>
      <section class="request-history"><div class="panel-section-head"><h3>Your requests</h3><span>${state.communityRequests.length} total</span></div>${state.communityRequests.length ? state.communityRequests.map(request => `<article class="request-card"><div><span class="mono">${escapeHtml(request.proposedName)}</span><h3>${escapeHtml(request.reason)}</h3><p>Intended members: ${escapeHtml(request.intendedMembers)}</p></div><span class="request-status request-${request.status.toLowerCase()}">${escapeHtml(request.status)}</span></article>`).join("") : `<p class="empty-copy">You have not requested a community yet.</p>`}</section>
    </div>`;
  }
  return `<div class="special-view"><header class="special-header"><span class="section-kicker">Institution governance</span><h1>Create or approve communities.</h1><p>Administrators can create an official community directly. Student and employee proposals remain requests until an administrator approves them.</p></header>
    <form id="admin-community-form" class="request-form admin-create-form">
      <div class="panel-section-head"><h3>Create an approved community</h3><span>ADMIN ONLY</span></div>
      <label>Community name<input name="name" required maxlength="50" placeholder="e.g. computer-science-society"></label>
      <label>Description and purpose<textarea name="description" required minlength="15" maxlength="400" placeholder="Explain what this community is for and what members should discuss."></textarea></label>
      <label>Who can participate?<input name="intendedMembers" maxlength="100" placeholder="e.g. CS students and faculty"></label>
      <div class="request-policy">${icon("shield")} This creates an approved discussion community for this institution. The complaints channel remains reserved for complaints only.</div>
      <button class="button button-primary" type="submit">Create approved community</button>
    </form>
    <section class="request-history"><div class="panel-section-head"><h3>Pending review</h3><span>${pending.length} pending</span></div>${pending.length ? pending.map(request => `<article class="request-card admin-request"><div><span class="mono">${escapeHtml(request.proposedName)}</span><h3>${escapeHtml(request.reason)}</h3><p>Requested by ${escapeHtml(request.requesterAlias)} · ${escapeHtml(request.requesterEmail || "Verified member")}</p><p>Intended members: ${escapeHtml(request.intendedMembers)}</p></div><div class="request-actions"><button class="button button-secondary" type="button" data-request-decision="reject" data-request-id="${request.id}">Reject</button><button class="button button-primary" type="button" data-request-decision="approve" data-request-id="${request.id}">Approve & create</button></div></article>`).join("") : `<p class="empty-copy">No community requests are waiting.</p>`}</section>
    ${history.length ? `<section class="request-history"><div class="panel-section-head"><h3>Decision history</h3><span>${history.length} reviewed</span></div>${history.map(request => `<article class="request-card"><div><span class="mono">${escapeHtml(request.proposedName)}</span><h3>${escapeHtml(request.reason)}</h3></div><span class="request-status request-${request.status.toLowerCase()}">${escapeHtml(request.status)}</span></article>`).join("")}</section>` : ""}
  </div>`;
}

function renderDirectorPanel() {
  const t = terms();
  const isAdmin = state.data.user.role === "admin";
  const identities = state.identities.slice(0, 4);
  const telemetry = state.telemetry;
  return `<aside class="director-panel" aria-label="Role and audit panel">
    <div class="panel-title"><h2>Live Demonstration</h2><button class="icon-button" type="button" data-notifications aria-label="Notifications">${icon("bell")}</button></div>
    <div class="role-switcher" aria-label="Demo role">
      <button type="button" class="${!isAdmin ? "active" : ""}" data-demo-role="student">${escapeHtml(t.member)} View</button>
      <button type="button" class="${isAdmin ? "active" : ""}" data-demo-role="admin">${escapeHtml(t.admin)} View</button>
    </div>
    ${isAdmin ? `<span class="audit-badge">${icon("eye")} Admin Audit Access Logged</span>` : ""}
    <section class="panel-section">
      <div class="panel-section-head"><h3>${isAdmin ? "Protected Identity Audit" : "Identity Protection"}</h3><span>${isAdmin ? `${identities.length} visible` : "ACTIVE"}</span></div>
      ${isAdmin ? `<div class="identity-list">${identities.map(item => `<article class="identity-row"><div class="identity-row-top"><span class="mono">${escapeHtml(item.alias)}</span><span class="ticket-id">${escapeHtml(item.ticketId || "")}</span></div><strong>${escapeHtml(item.name)}</strong><span class="mono">${escapeHtml(item.email)}</span><select data-status-post="${item.postId}" aria-label="Status for ${escapeHtml(item.title)}">${["Queued","Opened","In Review","Resolved","Closed"].map(status => `<option ${status === item.status ? "selected" : ""}>${status}</option>`).join("")}</select></article>`).join("")}</div>` : `<div class="privacy-visual"><span class="shield-ring">${icon("shield")}</span><h3>Identity Protected</h3><p>Peers receive your UNIFY alias. Real email access is restricted to logged director audits.</p></div>`}
    </section>
    <section class="panel-section">
      <div class="panel-section-head"><h3>OS System Telemetry</h3><span>${isAdmin ? "LIVE" : "DIRECTOR ONLY"}</span></div>
      ${isAdmin && telemetry ? `<div class="telemetry-grid">
        <div class="telemetry-item"><span class="telemetry-icon">${icon("key")}</span><div class="telemetry-copy"><strong>RBAC Access Matrix</strong><span>least privilege</span></div><span class="telemetry-value">${escapeHtml(telemetry.rbac.status)}</span></div>
        <div class="telemetry-item"><span class="telemetry-icon">${icon("queue")}</span><div class="telemetry-copy"><strong>Async FIFO Queue</strong><span>priority scheduler</span></div><span class="telemetry-value">${String(telemetry.queue.depth).padStart(2,"0")} queued</span></div>
        <div class="telemetry-item"><span class="telemetry-icon">${icon("server")}</span><div class="telemetry-copy"><strong>IPC Isolation</strong><span>channel boundary</span></div><span class="telemetry-value">${telemetry.ipc.channels} isolated</span></div>
        <div class="telemetry-item"><span class="telemetry-icon">${icon("cpu")}</span><div class="telemetry-copy"><strong>Worker Threads</strong><span>runtime pool</span></div><span class="telemetry-value">${String(telemetry.workers.active).padStart(2,"0")} active</span></div>
      </div>` : `<div class="telemetry-grid"><div class="telemetry-item"><span class="telemetry-icon">${icon("lock")}</span><div class="telemetry-copy"><strong>Telemetry Restricted</strong><span>switch to ${escapeHtml(t.admin)} View</span></div><span class="telemetry-value">LOCKED</span></div></div>`}
    </section>
  </aside>`;
}

function renderWorkspace() {
  const { user, organization, communities, subscription } = state.data;
  const t = terms();
  const isAdmin = user.role === "admin";
  const pendingRequests = state.communityRequests.filter(request => request.status === "Pending").length;
  const community = communities.find(item => item.id === state.selectedCommunity) || communities[0];
  const viewTitle = state.view === "billing" ? "Institutional Pricing" : state.view === "os" ? "OS Architecture" : state.view === "requests" ? (isAdmin ? "Create / Approve Communities" : "Request a Community") : community.name;
  const viewCopy = state.view === "channel" ? `${formatNumber(community.members)} verified members · ${community.activeNow} active now` : "UNIFY institutional workspace";
  const content = state.view === "billing" ? renderBillingContent() : state.view === "os" ? renderOsContent() : state.view === "requests" ? renderRequestsContent() : renderChannelContent();
  app.className = "";
  app.innerHTML = `<div class="workspace-app">
    <aside class="workspace-sidebar ${state.mobileMenuOpen ? "open" : ""}" aria-label="Workspace navigation">
      <div class="workspace-brand">${wordmark(true)}<button class="icon-button" type="button" data-menu aria-label="Close navigation">${icon("x")}</button></div>
      <div class="workspace-org"><strong>${escapeHtml(organization.name)}</strong><span class="domain-badge">${icon("domain")} Verified Domain: @${escapeHtml(organization.domains[0])}</span></div>
      <span class="sidebar-label">Communities</span>
      <nav class="channel-list">${communities.map(sidebarChannel).join("")}</nav>
      <span class="sidebar-label">Institution</span>
      <nav class="channel-list">
        <button class="platform-button ${state.view === "requests" ? "active" : ""}" type="button" data-workspace-view="requests">${icon("plus")}<span>${isAdmin ? "Create / approve communities" : "Request a community"}</span>${isAdmin && pendingRequests ? `<b class="request-count">${pendingRequests}</b>` : ""}</button>
        ${isAdmin ? `<button class="platform-button ${state.view === "billing" ? "active" : ""}" type="button" data-workspace-view="billing">${icon("credit")}<span>Plans & billing</span></button>` : ""}
        <button class="platform-button ${state.view === "os" ? "active" : ""}" type="button" data-workspace-view="os">${icon("cpu")}<span>OS architecture</span></button>
        <button class="platform-button" type="button" data-home>${icon("chart")}<span>Executive landing</span></button>
      </nav>
      <div class="sidebar-spacer"></div>
      ${isAdmin ? `<div class="pilot-card"><strong>${subscription.trialDaysLeft} days remain in institutional pilot</strong><span>Billing and renewal are managed by the organization.</span><div class="pilot-progress"><i></i></div></div>` : `<div class="pilot-card student-access-card"><strong>Institutional access active</strong><span>Covered by ${escapeHtml(organization.name)}. No individual payment required.</span>${icon("shield")}</div>`}
      <div class="protected-profile"><div class="alias-avatar">${escapeHtml(user.alias.replaceAll(/[^A-Z]/gi, "").slice(0,2).toUpperCase())}</div><div class="protected-copy"><strong>${escapeHtml(user.alias)}</strong><span>${icon("shield")} Identity Protected</span></div></div>
    </aside>

    <section class="workspace-center">
      <header class="workspace-header"><button class="icon-button workspace-menu" type="button" data-menu aria-label="Open navigation">${icon("menu")}</button><div class="channel-heading"><h1>${escapeHtml(viewTitle)}</h1><p>${escapeHtml(viewCopy)}</p></div><div class="header-meta"><span class="encrypted-badge">${icon("lock")} ${user.role === "admin" ? `${escapeHtml(t.admin)} audit mode` : "Pseudonymous mode"}</span><span class="member-count mono">@${escapeHtml(organization.domains[0])}</span></div></header>
      <main id="main-content" class="workspace-content">${content}</main>
    </section>
    ${renderDirectorPanel()}
  </div>`;
  document.title = `${viewTitle.replace("#","")} · UNIFY: THE CAMPUS VOICE`;
}

function render() {
  if (state.page === "workspace" && state.data) renderWorkspace();
  else renderLanding();
}

function updateAccessPath() {
  const t = terms();
  const creating = state.accessPath === "create";
  document.querySelectorAll("[data-access-path]").forEach(button => button.classList.toggle("active", button.dataset.accessPath === state.accessPath));
  joinForm.hidden = creating;
  organizationForm.hidden = !creating;
  document.querySelector("#join-title").textContent = creating
    ? `Create your ${state.mode === "campus" ? "university" : "workplace"} workspace`
    : `Join your ${state.mode === "campus" ? "campus" : "workplace"} workspace`;
  document.querySelector("#join-description").textContent = creating
    ? "Register the institution name and its official domain. UNIFY will lock the community to email addresses ending in that exact domain."
    : `Use a verified ${state.mode === "campus" ? "university" : "company"} email to enter a protected ${t.memberLower} workspace.`;
}

function updateModalMode() {
  const t = terms();
  document.querySelectorAll("[data-modal-mode]").forEach(button => button.classList.toggle("active", button.dataset.modalMode === state.mode));
  document.querySelector("#domain-note").innerHTML = `${state.mode === "campus" ? "Campus" : "Workplace"} demo domain: <strong>${escapeHtml(t.domain)}</strong>`;
  joinForm.elements.email.placeholder = t.email;
  organizationForm.elements.name.placeholder = state.mode === "campus" ? "Iqra University" : "Acme Corporation";
  organizationForm.elements.domain.placeholder = state.mode === "campus" ? "iqra.edu.pk" : "acme.com";
  organizationForm.elements.adminName.placeholder = state.mode === "campus" ? "Director or dean name" : "HR director name";
  organizationForm.elements.adminEmail.placeholder = state.mode === "campus" ? "name.id.campuslocation@iqra.edu.pk" : "name.id@acme.com";
  updateAccessPath();
}

function resetAccessForms() {
  joinForm.reset();
  organizationForm.reset();
  joinForm.querySelector('[data-step="details"]').hidden = false;
  joinForm.querySelector('[data-step="verify"]').hidden = true;
  organizationForm.querySelector('[data-org-step="details"]').hidden = false;
  organizationForm.querySelector('[data-org-step="verify"]').hidden = true;
  document.querySelector("#form-error").textContent = "";
  document.querySelector("#org-form-error").textContent = "";
}

async function completeVerification(result) {
  state.token = result.token;
  sessionStorage.setItem("unifyToken", result.token);
  await loadDashboard();
  await loadDirectorData();
  state.page = "workspace";
  state.view = result.user.role === "admin" ? "requests" : "channel";
  joinDialog.close();
  resetAccessForms();
  render();
  toast(`Verified. Your protected UNIFY identity is ${result.user.alias}.`);
}

async function submitPost(form) {
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const values = Object.fromEntries(new FormData(form));
    if (!values.category) values.category = state.selectedCommunity === "complaints-box" ? "General" : "Discussion";
    const post = await api("/api/posts", { method: "POST", body: JSON.stringify(values) });
    state.data.posts.unshift(post);
    form.reset();
    toast(state.selectedCommunity === "complaints-box" ? `Submitted as ${state.data.user.alias}. Your identity remains protected.` : "Verified thread published.");
    renderWorkspace();
  } catch (error) {
    toast(error.message, "error");
    button.disabled = false;
  }
}

async function submitCommunityRequest(form) {
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const request = await api("/api/community-requests", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    state.communityRequests.unshift(request);
    form.reset();
    toast("Community request sent to your institution administrator.");
    renderWorkspace();
  } catch (error) {
    toast(error.message, "error");
    button.disabled = false;
  }
}

async function submitAdminCommunity(form) {
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const community = await api("/api/admin/communities", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    state.data.communities.push(community);
    form.reset();
    toast(`${community.name} created as an approved community.`);
    renderWorkspace();
  } catch (error) {
    toast(error.message, "error");
    button.disabled = false;
  }
}

document.addEventListener("click", async event => {
  const target = event.target.closest("button, a");
  if (!target) return;

  if (target.dataset.scroll) {
    document.getElementById(target.dataset.scroll)?.scrollIntoView({ behavior: "smooth" });
    return;
  }

  if (target.dataset.mode) {
    state.mode = target.dataset.mode;
    sessionStorage.setItem("unifyMode", state.mode);
    renderLanding();
    return;
  }

  if (target.dataset.modalMode) {
    state.mode = target.dataset.modalMode;
    sessionStorage.setItem("unifyMode", state.mode);
    updateModalMode();
    return;
  }

  if (target.dataset.accessPath) {
    state.accessPath = target.dataset.accessPath;
    updateAccessPath();
    return;
  }

  if (target.hasAttribute("data-join-workspace")) {
    state.accessPath = "join";
    updateModalMode();
    joinDialog.showModal();
    return;
  }

  if (target.hasAttribute("data-create-workspace") || target.hasAttribute("data-open-join")) {
    state.accessPath = "create";
    updateModalMode();
    joinDialog.showModal();
    return;
  }

  if (target.hasAttribute("data-close-dialog")) {
    joinDialog.close();
    return;
  }

  if (target.hasAttribute("data-launch-demo")) {
    target.disabled = true;
    try {
      const role = target.dataset.launchDemo === "admin" ? "admin" : "student";
      await loginDemo(role);
      toast(`${role === "admin" ? terms().admin : terms().member} workspace demo launched.`);
    } catch (error) {
      toast(error.message, "error");
      target.disabled = false;
    }
    return;
  }

  if (target.dataset.demoRole) {
    target.disabled = true;
    try {
      await loginDemo(target.dataset.demoRole);
      toast(`${target.dataset.demoRole === "admin" ? terms().admin : terms().member} View active.`);
    } catch (error) {
      toast(error.message, "error");
    }
    return;
  }

  if (target.dataset.channel) {
    state.selectedCommunity = target.dataset.channel;
    state.view = "channel";
    state.mobileMenuOpen = false;
    renderWorkspace();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  if (target.dataset.workspaceView) {
    state.view = target.dataset.workspaceView;
    state.mobileMenuOpen = false;
    renderWorkspace();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  if (target.hasAttribute("data-home")) {
    state.page = "landing";
    state.mobileMenuOpen = false;
    renderLanding();
    window.scrollTo({ top: 0 });
    return;
  }

  if (target.hasAttribute("data-menu")) {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    renderWorkspace();
    return;
  }

  if (target.dataset.requestDecision) {
    target.disabled = true;
    try {
      const result = await api(`/api/admin/community-requests/${target.dataset.requestId}`, {
        method: "PATCH",
        body: JSON.stringify({ decision: target.dataset.requestDecision })
      });
      const index = state.communityRequests.findIndex(request => request.id === result.request.id);
      if (index >= 0) state.communityRequests[index] = result.request;
      if (result.community) state.data.communities.push(result.community);
      toast(result.community ? `${result.community.name} approved and created.` : "Community request rejected.");
      renderWorkspace();
    } catch (error) {
      toast(error.message, "error");
      target.disabled = false;
    }
    return;
  }

  if (target.dataset.openComplaint) {
    target.disabled = true;
    try {
      const updated = await api(`/api/admin/reports/${target.dataset.openComplaint}/open`, { method: "POST" });
      const index = state.data.posts.findIndex(item => item.id === updated.id);
      if (index >= 0) state.data.posts[index] = updated;
      const identity = state.identities.find(item => item.postId === updated.id);
      if (identity) identity.status = updated.status;
      toast(`${updated.ticketId} opened by the administrator.`);
      renderWorkspace();
    } catch (error) {
      toast(error.message, "error");
      target.disabled = false;
    }
    return;
  }

  if (target.dataset.upvote) {
    target.disabled = true;
    try {
      const result = await api(`/api/posts/${target.dataset.upvote}/upvote`, { method: "POST" });
      const post = state.data.posts.find(item => item.id === result.id);
      post.upvotes = result.upvotes;
      renderWorkspace();
    } catch (error) {
      toast(error.message, "error");
    }
    return;
  }

  if (target.dataset.plan) {
    try {
      const result = await api("/api/subscription/select", { method: "POST", body: JSON.stringify({ plan: target.dataset.plan }) });
      state.data.subscription = result.subscription;
      toast(result.message);
      renderWorkspace();
    } catch (error) {
      toast(error.message, "error");
    }
    return;
  }

  if (target.hasAttribute("data-notifications")) toast("No new director audit alerts.");
});

document.addEventListener("submit", event => {
  if (event.target.id === "post-form") {
    event.preventDefault();
    submitPost(event.target);
  }
  if (event.target.id === "community-request-form") {
    event.preventDefault();
    submitCommunityRequest(event.target);
  }
  if (event.target.id === "admin-community-form") {
    event.preventDefault();
    submitAdminCommunity(event.target);
  }
});

document.addEventListener("change", async event => {
  if (!event.target.dataset.statusPost) return;
  try {
    const updated = await api(`/api/admin/reports/${event.target.dataset.statusPost}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: event.target.value })
    });
    const index = state.data.posts.findIndex(item => item.id === updated.id);
    if (index >= 0) state.data.posts[index] = updated;
    const identity = state.identities.find(item => item.postId === updated.id);
    if (identity) identity.status = updated.status;
    toast(`${updated.ticketId} moved to ${updated.status}.`);
    renderWorkspace();
  } catch (error) {
    toast(error.message, "error");
  }
});

joinForm.addEventListener("submit", async event => {
  event.preventDefault();
  const errorBox = document.querySelector("#form-error");
  const detailsStep = joinForm.querySelector('[data-step="details"]');
  const verifyStep = joinForm.querySelector('[data-step="verify"]');
  errorBox.textContent = "";
  try {
    if (!detailsStep.hidden) {
      const values = Object.fromEntries(new FormData(joinForm));
      const result = await api("/api/auth/request-code", { method: "POST", body: JSON.stringify(values) });
      document.querySelector("#verification-message").textContent = `${result.message} Workspace: ${result.organization}.`;
      document.querySelector("#demo-code").textContent = result.demoCode;
      detailsStep.hidden = true;
      verifyStep.hidden = false;
      verifyStep.querySelector("input").focus();
    } else {
      const values = Object.fromEntries(new FormData(joinForm));
      const result = await api("/api/auth/verify", { method: "POST", body: JSON.stringify(values) });
      await completeVerification(result);
    }
  } catch (error) {
    errorBox.textContent = error.message;
  }
});

organizationForm.addEventListener("submit", async event => {
  event.preventDefault();
  const errorBox = document.querySelector("#org-form-error");
  const detailsStep = organizationForm.querySelector('[data-org-step="details"]');
  const verifyStep = organizationForm.querySelector('[data-org-step="verify"]');
  errorBox.textContent = "";
  try {
    const values = Object.fromEntries(new FormData(organizationForm));
    if (!detailsStep.hidden) {
      const result = await api("/api/organizations/onboard", {
        method: "POST",
        body: JSON.stringify({ ...values, type: state.mode === "corporate" ? "Workplace" : "University" })
      });
      document.querySelector("#org-verification-message").textContent = `${result.message} Verified boundary: ${result.domain}.`;
      document.querySelector("#org-demo-code").textContent = result.demoCode;
      detailsStep.hidden = true;
      verifyStep.hidden = false;
      verifyStep.querySelector("input").focus();
    } else {
      const result = await api("/api/auth/verify", {
        method: "POST",
        body: JSON.stringify({ email: values.adminEmail, code: values.code })
      });
      await completeVerification(result);
    }
  } catch (error) {
    errorBox.textContent = error.message;
  }
});

joinDialog.addEventListener("click", event => {
  const bounds = joinDialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) joinDialog.close();
});

async function initialize() {
  try {
    if (state.token) {
      try {
        await loadDashboard();
        await loadDirectorData();
        state.page = "workspace";
      } catch {
        state.token = "";
        sessionStorage.removeItem("unifyToken");
      }
    }
    render();
  } catch (error) {
    app.innerHTML = `<div class="app-loading"><h1>UNIFY could not start</h1><p>${escapeHtml(error.message)}</p><p>Start the Node server and refresh this page.</p></div>`;
  }
}

initialize();
