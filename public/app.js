const app = document.querySelector("#app");
const accessPage = document.querySelector("#access-page");
const accessHeading = document.querySelector("#join-title");
const skipLink = document.querySelector(".skip-link");
const joinForm = document.querySelector("#join-form");
const organizationForm = document.querySelector("#organization-form");
const toastRegion = document.querySelector("#toast-region");

const state = {
  token: sessionStorage.getItem("unifyToken") || "",
  page: "landing",
  mode: sessionStorage.getItem("unifyMode") || "campus",
  data: null,
  view: "activity",
  selectedCommunity: "complaints-box",
  identities: [],
  communityRequests: [],
  accounts: [],
  accountSearch: "",
  accessPath: "join",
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
    domain: "@iqra.edu.pk",
    email: "name.id@iqra.edu.pk",
    organization: "Iqra University"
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

function wordmark() {
  return `<span class="wordmark"><span class="wordmark-emblem" aria-hidden="true"></span><span class="wordmark-text"><strong>UNIFY</strong><span class="brand-subtitle">THE CAMPUS VOICE</span></span></span>`;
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
    return;
  }
  state.identities = await api("/api/admin/identities");
}

function renderLanding() {
  app.hidden = true;
  accessPage.hidden = false;
  skipLink.href = "#access-main";
  updateAccessMode();
  document.title = "UNIFY: THE CAMPUS VOICE";
}

function sidebarChannel(community) {
  const isComplaint = community.kind === "complaint";
  return `<button class="channel-button ${isComplaint ? "complaint-channel" : ""} ${state.view === "channel" && state.selectedCommunity === community.id ? "active" : ""}" type="button" data-channel="${community.id}">${icon(isComplaint ? "shield" : "hash")}<span>${escapeHtml(community.name.replace("#", ""))}</span>${isComplaint ? `<i class="unread" aria-hidden="true"></i>` : ""}</button>`;
}

function identityFor(postId) {
  return state.identities.find(item => item.postId === postId);
}

function endorseButton(post) {
  return `<button class="endorse-button" type="button" data-upvote="${post.id}" aria-pressed="${post.endorsed}" ${post.endorsed ? "disabled" : ""}>${icon("heart")}<span>${post.endorsed ? "Endorsed" : "Endorse"} · ${post.upvotes}</span></button>`;
}

function postCard(post, community) {
  const identity = state.data.user.role === "admin" ? identityFor(post.id) : null;
  const isComplaint = community.kind === "complaint";
  const wasOpened = ["Opened", "Resolved", "Closed"].includes(post.status);
  return `<article class="post-card ${isComplaint ? "complaint-card" : ""} ${isComplaint && wasOpened ? "complaint-opened" : ""}" data-post-id="${post.id}">
    <div class="post-head"><div class="alias-avatar">${escapeHtml(post.author.replaceAll(/[^A-Z]/gi, "").slice(0, 2).toUpperCase())}</div><div class="post-author"><strong>${escapeHtml(post.author)}</strong><span>${state.view === "activity" ? escapeHtml(community.name) : "Verified member"} · ${formatDate(post.createdAt)}</span></div><span class="ticket-id">${escapeHtml(post.ticketId || "#UN-PENDING")}</span></div>
    ${identity ? `<div class="real-identity-inline">${icon("eye")} <strong>${escapeHtml(identity.name)}</strong> · <span class="mono">${escapeHtml(identity.email)}</span></div>` : ""}
    <h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.content)}</p>
    <div class="post-footer">
      ${isComplaint ? `<span class="complaint-label">${icon("shield")} Protected complaint</span>` : endorseButton(post)}
      <span class="category-tag">${escapeHtml(post.category)}</span>
      ${isComplaint && state.data.user.role === "admin" && !wasOpened ? `<button class="open-complaint-button" type="button" data-open-complaint="${post.id}">${icon("eye")} Open complaint</button>` : ""}
      <span class="status-pill ${statusClass(post.status)}">${escapeHtml(post.status)}</span>
    </div>
  </article>`;
}

function renderActivityContent() {
  const communities = new Map(state.data.communities.map(community => [community.id, community]));
  const mine = state.data.posts.filter(post => post.isMine);
  const groups = [
    { kind: "discussion", title: "Messages", icon: "message", channel: "general-townhall", empty: "You haven't posted any messages yet." },
    { kind: "complaint", title: "Complaints", icon: "shield", channel: "complaints-box", empty: "You haven't submitted any complaints." }
  ];
  return groups.map(group => {
    const posts = mine.filter(post => communities.get(post.communityId)?.kind === group.kind);
    const channel = communities.get(group.channel);
    return `<section class="activity-section">
      <h2>${icon(group.icon)} ${group.title} <span>${posts.length}</span></h2>
      <div class="feed">${posts.length
        ? posts.map(post => postCard(post, communities.get(post.communityId))).join("")
        : `<div class="activity-empty"><p>${group.empty}</p>${channel ? `<button type="button" data-channel="${channel.id}">Go to ${escapeHtml(channel.name)} ${icon("chevron")}</button>` : ""}</div>`}
      </div>
    </section>`;
  }).join("");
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
  const domain = state.data.organization.domains[0];
  return `<div class="channel-intro"><div class="channel-icon">${icon(community.kind === "complaint" ? "shield" : "hash")}</div><div><h2>${escapeHtml(community.name)}</h2><p>${escapeHtml(community.description)}</p><span class="security-note">${icon(community.kind === "complaint" ? "lock" : "domain")} ${community.kind === "complaint" ? "Pseudonymous identities · director audit restricted" : `Verified @${escapeHtml(domain)} members only`}</span></div></div>
    ${channelComposer(community)}
    <div class="feed">${posts.length ? posts.map(post => postCard(post, community)).join("") : `<article class="post-card"><h3>${community.kind === "complaint" ? "No complaints submitted" : "No discussions yet"}</h3><p>${community.kind === "complaint" ? "New protected complaints will appear in this queue." : "Start the first verified conversation in this community."}</p></article>`}</div>`;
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

function renderAccountRows() {
  const query = state.accountSearch.trim().toLowerCase();
  const accounts = state.accounts.filter(account => [account.name, account.email]
    .some(value => String(value || "").toLowerCase().includes(query)));
  if (!accounts.length) return `<p class="empty-copy">${query ? "No accounts match your search." : "No accounts found."}</p>`;

  return accounts.map(account => {
    const roleLabel = account.isOwner ? "Owner" : account.role === "admin" ? "Approved admin" : account.role === "member" ? "Member" : terms().member;
    const blocked = Boolean(account.disabledAt);
    const action = blocked ? "Restore access" : "Remove access";
    const canChangeAccess = blocked || account.role !== "admin";
    return `<article class="request-card account-card">
      <div class="account-details">
        <h3>${escapeHtml(account.name)}</h3>
        <span class="mono">${escapeHtml(account.email)}</span>
        <p>${roleLabel} · ${account.emailVerifiedAt ? "Inbox verified" : "Email verification not recorded"}${account.createdAt ? ` · Joined ${formatDate(account.createdAt)}` : ""}</p>
        ${account.wasLegacyAdmin ? '<span class="request-status request-pending">Previously marked as admin</span>' : ""}
      </div>
      <div class="account-access">
        <span class="request-status ${blocked ? "request-rejected" : "request-approved"}">${blocked ? "Access removed" : "Active"}</span>
        ${canChangeAccess ? `<div class="request-actions"><button class="button button-secondary" type="button" data-account-id="${escapeHtml(account.id)}" data-account-action="${blocked ? "restore" : "remove"}" aria-label="${action} for ${escapeHtml(account.email)}">${action}</button></div>` : ""}
      </div>
    </article>`;
  }).join("");
}

function renderAccountsContent() {
  const domains = state.data.organization.domains.map(domain => `@${domain}`).join(", ");
  return `<div class="special-view">
    <header class="special-header"><h1>Workspace accounts</h1><p>Review signup names and emails for ${escapeHtml(domains)}. Confirm any suspected impersonation before removing access.</p></header>
    <section class="request-history" aria-label="Registered accounts">
      <label for="account-search">Search by name or email
        <input id="account-search" type="search" autocomplete="off" value="${escapeHtml(state.accountSearch)}">
      </label>
      <div id="account-results" class="account-results">${renderAccountRows()}</div>
    </section>
  </div>`;
}

function renderDirectorPanel() {
  const isAdmin = state.data.user.role === "admin";
  const identities = state.identities.slice(0, 4);
  return `<aside class="director-panel" aria-label="Role and audit panel">
    <div class="panel-title"><h2>${isAdmin ? "Administrator tools" : "Member privacy"}</h2><button class="icon-button" type="button" data-notifications aria-label="Notifications">${icon("bell")}</button></div>
    ${isAdmin ? `<span class="audit-badge">${icon("eye")} Admin Audit Access Logged</span>` : ""}
    <section class="panel-section">
      <div class="panel-section-head"><h3>${isAdmin ? "Protected Identity Audit" : "Identity Protection"}</h3><span>${isAdmin ? `${identities.length} visible` : "ACTIVE"}</span></div>
      ${isAdmin ? `<div class="identity-list">${identities.map(item => `<article class="identity-row"><div class="identity-row-top"><span class="mono">${escapeHtml(item.alias)}</span><span class="ticket-id">${escapeHtml(item.ticketId || "")}</span></div><strong>${escapeHtml(item.name)}</strong><span class="mono">${escapeHtml(item.email)}</span><select data-status-post="${item.postId}" aria-label="Status for ${escapeHtml(item.title)}">${["Queued","Opened","In Review","Resolved","Closed"].map(status => `<option ${status === item.status ? "selected" : ""}>${status}</option>`).join("")}</select></article>`).join("")}</div>` : `<div class="privacy-visual"><span class="shield-ring">${icon("shield")}</span><h3>Identity Protected</h3><p>Peers see your UNIFY alias. Authorized staff can review registered emails for institutional account management and complaint review.</p></div>`}
    </section>
  </aside>`;
}

function renderWorkspace() {
  const { user, organization, communities } = state.data;
  const t = terms();
  const isAdmin = user.role === "admin";
  const pendingRequests = state.communityRequests.filter(request => request.status === "Pending").length;
  const community = communities.find(item => item.id === state.selectedCommunity) || communities[0];
  const reviewingAccounts = user.isOwner && state.view === "accounts";
  const home = state.view === "activity";
  const profileRole = isAdmin ? "Admin" : user.role === "member" ? "Member" : t.member;
  let viewTitle, content;
  let viewCopy = "UNIFY institutional workspace";
  if (home) {
    viewTitle = "My Activity";
    viewCopy = "Your messages and complaints";
    content = renderActivityContent();
  } else if (reviewingAccounts) {
    viewTitle = "Manage accounts";
    content = renderAccountsContent();
  } else if (state.view === "requests") {
    viewTitle = isAdmin ? "Create / Approve Communities" : "Request a Community";
    content = renderRequestsContent();
  } else {
    viewTitle = community.name;
    viewCopy = `${formatNumber(community.members)} verified members · ${community.activeNow} active now`;
    content = renderChannelContent();
  }
  accessPage.hidden = true;
  app.hidden = false;
  skipLink.href = "#main-content";
  app.className = "";
  app.innerHTML = `<div class="workspace-app">
    <aside class="workspace-sidebar ${state.mobileMenuOpen ? "open" : ""}" aria-label="Workspace navigation">
      <div class="workspace-brand">${wordmark()}<button class="icon-button" type="button" data-menu aria-label="Close navigation">${icon("x")}</button></div>
      <div class="workspace-org"><strong>${escapeHtml(organization.name)}</strong><span class="domain-badge">${icon("domain")} Verified Domain: @${escapeHtml(organization.domains[0])}</span></div>
      <button class="platform-button ${home ? "active" : ""}" type="button" data-home data-workspace-view="activity" ${home ? 'aria-current="page"' : ""}>${icon("home")}<span>Home</span></button>
      <span class="sidebar-label">Communities</span>
      <nav class="channel-list">${communities.map(sidebarChannel).join("")}</nav>
      <span class="sidebar-label">Institution</span>
      <nav class="channel-list">
        <button class="platform-button ${state.view === "requests" ? "active" : ""}" type="button" data-workspace-view="requests">${icon("plus")}<span>${isAdmin ? "Create / approve communities" : "Request a community"}</span>${isAdmin && pendingRequests ? `<b class="request-count">${pendingRequests}</b>` : ""}</button>
        ${user.isOwner ? `<button class="platform-button ${reviewingAccounts ? "active" : ""}" type="button" data-workspace-view="accounts">${icon("users")}<span>Manage accounts</span></button>` : ""}
      </nav>
      <div class="sidebar-spacer"></div>
      <button class="platform-button" type="button" data-logout>${icon("logout")}<span>Log out</span></button>
      <div class="protected-profile"><div class="alias-avatar">${escapeHtml(user.alias.replaceAll(/[^A-Z]/gi, "").slice(0,2).toUpperCase())}</div><div class="protected-copy"><strong>${escapeHtml(user.alias)}</strong><span>${icon("shield")} ${profileRole} · Identity Protected</span></div></div>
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
  const creating = state.accessPath === "create";
  accessPage.querySelectorAll("[data-access-path]").forEach(button => {
    const selected = button.dataset.accessPath === state.accessPath;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  joinForm.hidden = creating;
  organizationForm.hidden = !creating;
  accessHeading.textContent = creating ? "Create your workspace" : "Log in to UNIFY";
  document.querySelector("#join-description").textContent = creating
    ? `Register your ${state.mode === "campus" ? "university" : "workplace"} and verify its official email domain.`
    : "Use your institutional email to join or return to your workspace.";
}

function updateAccessMode() {
  const t = terms();
  accessPage.querySelectorAll("[data-access-mode]").forEach(button => {
    const selected = button.dataset.accessMode === state.mode;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  document.querySelector("#domain-note").innerHTML = `${state.mode === "campus" ? "University email domain" : "Workplace demo domain"}: <strong>${escapeHtml(t.domain)}</strong>`;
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
  state.accounts = [];
  state.accountSearch = "";
  state.token = result.token;
  sessionStorage.setItem("unifyToken", result.token);
  await loadDashboard();
  await loadDirectorData();
  state.page = "workspace";
  state.view = state.data.user.role === "admin" ? "requests" : "activity";
  resetAccessForms();
  render();
  window.scrollTo({ top: 0 });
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

  if (target.hasAttribute("data-logo-motion")) {
    const paused = target.closest(".logo-stage").classList.toggle("motion-paused");
    target.querySelector("use").setAttribute("href", paused ? "#i-play" : "#i-pause");
    target.setAttribute("aria-label", paused ? "Resume logo motion" : "Pause logo motion");
    return;
  }

  if (target.dataset.accessMode) {
    state.mode = target.dataset.accessMode;
    sessionStorage.setItem("unifyMode", state.mode);
    updateAccessMode();
    return;
  }

  if (target.dataset.accessPath) {
    state.accessPath = target.dataset.accessPath;
    updateAccessPath();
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
    const view = target.dataset.workspaceView;
    if (view === "accounts" || view === "activity") {
      target.disabled = true;
      try {
        const data = await api(view === "accounts" ? "/api/owner/accounts" : "/api/dashboard");
        if (!target.isConnected) return;
        if (view === "accounts") state.accounts = data;
        else state.data = data;
      } catch (error) {
        toast(error.message, "error");
        target.disabled = false;
        return;
      }
    }
    state.view = view;
    state.mobileMenuOpen = false;
    renderWorkspace();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  if (target.hasAttribute("data-logout")) {
    target.disabled = true;
    try {
      await api("/api/auth/logout", { method: "POST" });
      sessionStorage.removeItem("unifyToken");
      window.location.reload();
    } catch (error) {
      toast(error.message, "error");
      target.disabled = false;
    }
    return;
  }

  if (target.hasAttribute("data-menu")) {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    renderWorkspace();
    return;
  }

  if (target.dataset.accountId) {
    const account = state.accounts.find(item => item.id === target.dataset.accountId);
    if (!account) return;
    const disabled = target.dataset.accountAction === "remove";
    if (disabled && !window.confirm(`Remove workspace access for ${account.email}? This signs them out and blocks future logins.`)) return;
    target.disabled = true;
    try {
      const updated = await api(`/api/owner/accounts/${encodeURIComponent(account.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ disabled })
      });
      state.accounts = state.accounts.map(item => item.id === updated.id ? updated : item);
      const results = document.querySelector("#account-results");
      if (results) results.innerHTML = renderAccountRows();
      toast(disabled ? "Account access removed." : "Account access restored.");
    } catch (error) {
      toast(error.message, "error");
      target.disabled = false;
    }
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
    if (target.disabled) return;
    target.disabled = true;
    try {
      const result = await api(`/api/posts/${target.dataset.upvote}/upvote`, { method: "POST" });
      const post = state.data.posts.find(item => item.id === result.id);
      if (post) {
        post.upvotes = result.upvotes;
        post.endorsed = result.endorsed;
        const button = app.querySelector(`[data-upvote="${post.id}"]`);
        if (button) button.outerHTML = endorseButton(post);
      }
    } catch (error) {
      target.disabled = false;
      toast(error.message, "error");
    }
    return;
  }

  if (target.hasAttribute("data-notifications")) toast("No new director audit alerts.");
});

document.addEventListener("input", event => {
  if (event.target.id !== "account-search") return;
  state.accountSearch = event.target.value;
  document.querySelector("#account-results").innerHTML = renderAccountRows();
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
  const button = event.submitter;
  if (button) button.disabled = true;
  const errorBox = document.querySelector("#form-error");
  const detailsStep = joinForm.querySelector('[data-step="details"]');
  const verifyStep = joinForm.querySelector('[data-step="verify"]');
  errorBox.textContent = "";
  try {
    if (!detailsStep.hidden) {
      const values = Object.fromEntries(new FormData(joinForm));
      const result = await api("/api/auth/request-code", { method: "POST", body: JSON.stringify(values) });
      document.querySelector("#verification-message").textContent = `${result.message} Workspace: ${result.organization}.`;
      const demoCodeNote = document.querySelector("#demo-code-note");
      demoCodeNote.hidden = !result.demoCode;
      document.querySelector("#demo-code").textContent = result.demoCode || "";
      detailsStep.hidden = true;
      verifyStep.hidden = false;
      if (!joinForm.hidden) verifyStep.querySelector("input").focus();
    } else {
      const values = Object.fromEntries(new FormData(joinForm));
      const result = await api("/api/auth/verify", { method: "POST", body: JSON.stringify(values) });
      await completeVerification(result);
    }
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    if (button) button.disabled = false;
  }
});

organizationForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.submitter;
  if (button) button.disabled = true;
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
      const demoCodeNote = document.querySelector("#org-demo-code-note");
      demoCodeNote.hidden = !result.demoCode;
      document.querySelector("#org-demo-code").textContent = result.demoCode || "";
      detailsStep.hidden = true;
      verifyStep.hidden = false;
      if (!organizationForm.hidden) verifyStep.querySelector("input").focus();
    } else {
      const result = await api("/api/auth/verify", {
        method: "POST",
        body: JSON.stringify({ email: values.adminEmail, code: values.code })
      });
      await completeVerification(result);
    }
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    if (button) button.disabled = false;
  }
});

async function initialize() {
  try {
    if (state.token) {
      try {
        await loadDashboard();
        await loadDirectorData();
        state.page = "workspace";
        state.view = state.data.user.role === "admin" ? "requests" : "activity";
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
