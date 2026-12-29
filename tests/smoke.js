const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const port = 3300 + Math.floor(Math.random() * 400);
const root = path.resolve(__dirname, "..");
const databasePath = path.join(root, "data", `test-db-${crypto.randomUUID()}.json`);
const baseUrl = `http://127.0.0.1:${port}`;
const approvedAdminEmail = "ali.noor@nu.edu.pk";
const university = {
  name: "Coastal University", shortName: "CU", type: "University",
  domain: "coastal.example.edu", memberDomain: "students.coastal.example.edu",
  adminName: "Test Director", adminEmail: "name.104.isb@coastal.example.edu"
};
const workplace = {
  name: "Harbor Studio", shortName: "HS", type: "Workplace",
  domain: "studio.example.com", adminName: "HR Director", adminEmail: "hr@studio.example.com"
};
const ownerEmail = "owner@nu.edu.pk";

function request(pathname, options = {}, token = "") {
  return fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
}

function waitForServer(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Server did not start in time.")), 8000);
    child.stdout.on("data", chunk => {
      if (chunk.toString().includes("UNIFY: THE CAMPUS VOICE is running")) {
        clearTimeout(timeout);
        resolve();
      }
    });
    child.stderr.on("data", chunk => process.stderr.write(chunk));
    child.on("exit", code => {
      clearTimeout(timeout);
      reject(new Error(`Server exited early with code ${code}.`));
    });
  });
}

async function json(response) {
  const body = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${JSON.stringify(body)}`);
  return body;
}

function submit(path, body) {
  return request(path, { method: "POST", body: JSON.stringify(body) });
}

async function verify(email, challenge, claims = {}) {
  assert.match(challenge.demoCode, /^\d{6}$/);
  return json(await submit("/api/auth/verify", { email, code: challenge.demoCode, ...claims }));
}

async function loginWithVerifiedEmail(email, name) {
  return verify(email, await json(await submit("/api/auth/request-code", { email, name })));
}

function signup(email, type, name = "Test Member", claims = {}) {
  return submit("/api/auth/request-code", { intent: "signup", email, name, type, ...claims });
}

async function expectMissingAdmin(email, type) {
  const response = await signup(email, type);
  assert.equal(response.status, 403);
  const body = await response.json();
  assert.match(body.error, /admin account/i);
  assert.equal(body.demoCode, undefined);
}

async function checkMemberSignup() {
  const onboard = body => submit("/api/organizations/onboard", body);
  assert.equal((await onboard({ ...university, adminEmail: "other@coastal.example.edu" })).status, 403);
  assert.equal((await onboard({ ...university, memberDomain: "unrelated.example.edu" })).status, 400);
  await expectMissingAdmin("1234@unknown.example.edu", "University");
  await expectMissingAdmin("staff@unknown.example.com", "Workplace");
  await expectMissingAdmin("staff@acme.com", "Workplace");
  await expectMissingAdmin("instructor@iqra.edu.pk", "University");
  await expectMissingAdmin("student.123.isb@iqra.edu.pk", "University");
  assert.equal((await signup("invalid..id@nu.edu.pk", "University")).status, 400);
  assert.equal((await signup(ownerEmail, "University")).status, 403);
  assert.equal((await onboard({
    ...university, domain: "iqra.edu.pk", memberDomain: "", adminEmail: "instructor@iqra.edu.pk"
  })).status, 403);

  let campusAdmin;
  for (const [org, email, wrongType] of [
    [university, "123456@students.coastal.example.edu", "Workplace"],
    [workplace, "staff-name@studio.example.com", "University"]
  ]) {
    const challenge = await json(await onboard(org));
    await expectMissingAdmin(email, org.type);
    const admin = await verify(org.adminEmail, challenge);
    assert.equal(admin.user.role, "admin");
    if (org === university) campusAdmin = admin;
    else assert.notEqual(admin.user.organizationId, campusAdmin.user.organizationId);

    const login = await submit("/api/auth/request-code", { email, name: "Test Member" });
    assert.equal(login.status, 404);
    assert.equal((await login.json()).demoCode, undefined);
    assert.equal((await signup(email, wrongType)).status, 403);
    const claims = { role: "admin", isOwner: true, organizationId: "org-nu" };
    const invitation = await json(await signup(email.toUpperCase(), org.type, "Test Member", claims));
    assert.equal(invitation.organization, org.name);
    const member = await verify(email, invitation, claims);
    assert.equal(member.user.organizationId, admin.user.organizationId);
    assert.notEqual(member.user.role, "admin");
    assert.equal(member.user.isOwner, false);
    assert.equal((await request("/api/admin/identities", {}, member.token)).status, 403);
    assert.equal((await request("/api/owner/accounts", {}, member.token)).status, 403);
    assert.equal((await signup(email, org.type)).status, 409);
    const returning = await loginWithVerifiedEmail(email);
    assert.equal(returning.user.id, member.user.id);
    const dashboard = await json(await request("/api/dashboard", {}, returning.token));
    assert.equal(dashboard.organization.name, org.name);
    assert.ok(dashboard.organization.domains.includes(email.split("@")[1]));
    assert.equal(dashboard.posts.length, 0);
  }
  await expectMissingAdmin("123456@other.coastal.example.edu", "University");
  return campusAdmin;
}

function checkPublicPost(post) {
  assert.equal(typeof post.isMine, "boolean");
  assert.equal(typeof post.endorsed, "boolean");
  for (const key of ["authorId", "endorsedBy", "openedBy"]) assert.ok(!(key in post), key);
}

async function checkEndorsements(thread, existing, authorToken, voterToken) {
  const endorse = async (token, id = thread.id) =>
    json(await request(`/api/posts/${id}/upvote`, { method: "POST" }, token));

  const expected = { id: thread.id, upvotes: 1, endorsed: true };
  const attempts = await Promise.all([endorse(voterToken), endorse(voterToken)]);
  for (const result of attempts) assert.deepEqual(result, expected);
  const anotherSession = await loginWithVerifiedEmail("NOT.AN.ADMIN@nu.edu.pk", "Another name");
  assert.deepEqual(await endorse(anotherSession.token), expected);
  assert.equal((await request("/api/auth/logout", { method: "POST" }, anotherSession.token)).status, 200);
  assert.equal((await request("/api/dashboard", {}, anotherSession.token)).status, 401);

  const byAuthor = await json(await request("/api/dashboard", {}, authorToken));
  assert.equal(byAuthor.posts.find(post => post.id === thread.id).endorsed, false);
  assert.equal((await endorse(authorToken)).upvotes, 2);
  assert.equal((await endorse(voterToken)).upvotes, 2);
  assert.equal((await endorse(voterToken, existing.id)).upvotes, existing.upvotes + 1);
}

async function run() {
  const child = spawn(process.execPath, [path.join(root, "server.js")], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_FILE: databasePath,
      NODE_ENV: "test",
      ALLOW_DEMO_AUTH: "true",
      APPROVED_ADMIN_EMAILS: ` ${approvedAdminEmail.toUpperCase()}, ${university.adminEmail}, ${workplace.adminEmail}, instructor@iqra.edu.pk `,
      WORKSPACE_OWNER_EMAILS: `${ownerEmail}, instructor@iqra.edu.pk`
    },
    stdio: ["ignore", "pipe", "pipe"]
  });

  try {
    await waitForServer(child);

    const health = await json(await request("/api/health"));
    if (!health.ok) throw new Error("Health check failed.");

    const logo = await request("/unify-logo.png");
    if (!logo.ok || logo.headers.get("content-type") !== "image/png") {
      throw new Error("The UNIFY logo must be served as an image.");
    }
    const logoBytes = Buffer.from(await logo.arrayBuffer());
    if (!logoBytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      throw new Error("The UNIFY logo response is not a PNG.");
    }

    const removedDemoLogin = await request("/api/auth/demo", {
      method: "POST",
      body: JSON.stringify({ role: "admin", mode: "campus" })
    });
    if (removedDemoLogin.status !== 404) throw new Error("The insecure demo-role login endpoint is still available.");

    const studentLogin = await loginWithVerifiedEmail("sana.malik@nu.edu.pk", "Sana Malik");
    const studentToken = studentLogin.token;

    const dashboard = await json(await request("/api/dashboard", {}, studentToken));
    if (dashboard.user.role !== "student" || dashboard.communities.length < 4) {
      throw new Error("Student dashboard payload is incomplete.");
    }
    if ("subscription" in dashboard) throw new Error("Legacy subscription data is still exposed by the dashboard.");

    const newEmail = "not.an.admin@nu.edu.pk";
    const sameDomainLogin = await verify(newEmail, await json(await signup(newEmail, "University", "Dr. Samina Qureshi")));
    if (sameDomainLogin.user.role !== "student") {
      throw new Error("A matching institutional domain incorrectly granted administrator access.");
    }
    const sameDomainAdminAccess = await request("/api/admin/identities", {}, sameDomainLogin.token);
    if (sameDomainAdminAccess.status !== 403) {
      throw new Error("An unregistered same-domain email reached an administrator endpoint.");
    }

    const legacyAdmin = await loginWithVerifiedEmail("dean@nu.edu.pk", "Dr. Samina Qureshi");
    if (legacyAdmin.user.id !== "usr-admin" || legacyAdmin.user.role !== "student") {
      throw new Error("The legacy administrator account must be preserved with member access.");
    }
    const legacyDashboard = await json(await request("/api/dashboard", {}, legacyAdmin.token));
    const legacyVault = await request("/api/admin/identities", {}, legacyAdmin.token);
    if (legacyDashboard.user.role !== "student" || legacyVault.status !== 403) {
      throw new Error("The legacy administrator flag still grants admin access.");
    }

    const forbiddenVault = await request("/api/admin/identities", {}, studentToken);
    if (forbiddenVault.status !== 403) throw new Error("Identity vault was not protected from a student.");

    const report = await json(await request("/api/posts", {
      method: "POST",
      body: JSON.stringify({
        communityId: "complaints-box",
        title: "Smoke test concern",
        content: "This verifies that the protected submission route works.",
        category: "General",
        priority: "medium"
      })
    }, studentToken));
    if (report.authorId || report.author !== dashboard.user.alias) {
      throw new Error("Public report response leaked or omitted identity information.");
    }

    const thread = await json(await request("/api/posts", {
      method: "POST",
      body: JSON.stringify({ communityId: "general-townhall", title: "Town hall", content: "When is the next meeting?" })
    }, studentToken));
    for (const post of [thread, report]) {
      checkPublicPost(post);
      assert.equal(post.isMine, true);
      assert.equal(post.endorsed, false);
    }
    const existing = dashboard.posts.find(post => post.communityId === "general-townhall");
    await checkEndorsements(thread, existing, studentToken, sameDomainLogin.token);
    const peer = await json(await request("/api/dashboard", {}, sameDomainLogin.token));
    assert.ok(peer.posts.every(post => post.isMine === false));
    assert.equal(peer.posts.find(post => post.id === thread.id).endorsed, true);

    const communityRequest = await json(await request("/api/community-requests", {
      method: "POST",
      body: JSON.stringify({
        name: "Systems Study Circle",
        reason: "Students need a moderated space for operating systems study sessions.",
        intendedMembers: "Computer science students and faculty"
      })
    }, studentToken));
    const ownRequests = await json(await request("/api/community-requests", {}, studentToken));
    if (!ownRequests.some(item => item.id === communityRequest.id && item.status === "Pending")) {
      throw new Error("Student community request was not recorded.");
    }
    const forbiddenApproval = await request(`/api/admin/community-requests/${communityRequest.id}`, {
      method: "PATCH",
      body: JSON.stringify({ decision: "approve" })
    }, studentToken);
    if (forbiddenApproval.status !== 403) throw new Error("Student was able to approve a community request.");
    const forbiddenDirectCommunity = await request("/api/admin/communities", {
      method: "POST",
      body: JSON.stringify({ name: "Unauthorized Group", description: "A student must not create this community directly." })
    }, studentToken);
    if (forbiddenDirectCommunity.status !== 403) throw new Error("Student was able to create a community directly.");
    const complaintEndorsement = await request(`/api/posts/${report.id}/upvote`, { method: "POST" }, studentToken);
    if (complaintEndorsement.status !== 400) throw new Error("Complaint channel accepted a social endorsement.");

    const adminLogin = await loginWithVerifiedEmail(approvedAdminEmail, "Ali Noor");
    if (adminLogin.user.id !== "usr-student-2" || adminLogin.user.role !== "admin") {
      throw new Error("The approved email could not take over administration using its existing member account.");
    }
    const adminToken = adminLogin.token;

    const adminCreatedCommunity = await json(await request("/api/admin/communities", {
      method: "POST",
      body: JSON.stringify({
        name: "Dean Notices",
        description: "An official community for verified academic notices and guidance.",
        intendedMembers: "All verified students and faculty"
      })
    }, adminToken));
    if (adminCreatedCommunity.name !== "#dean-notices") {
      throw new Error("Administrator could not create an approved community directly.");
    }

    const approval = await json(await request(`/api/admin/community-requests/${communityRequest.id}`, {
      method: "PATCH",
      body: JSON.stringify({ decision: "approve" })
    }, adminToken));
    if (!approval.community || approval.request.status !== "Approved") {
      throw new Error("Administrator could not approve and create a community.");
    }
    const adminDashboard = await json(await request("/api/dashboard", {}, adminToken));
    if (!adminDashboard.communities.some(item => item.name === "#systems-study-circle")) {
      throw new Error("Approved community is missing from the institution workspace.");
    }

    const identities = await json(await request("/api/admin/identities", {}, adminToken));
    const identity = identities.find(item => item.postId === report.id);
    if (!identity || identity.email !== dashboard.user.email) {
      throw new Error("Admin identity mapping is missing.");
    }

    const opened = await json(await request(`/api/admin/reports/${report.id}/open`, {
      method: "POST"
    }, adminToken));
    if (opened.status !== "Opened" || !opened.openedAt) {
      throw new Error("Opening a complaint did not create the green opened state.");
    }

    const updated = await json(await request(`/api/admin/reports/${report.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status: "In Review" })
    }, adminToken));
    if (updated.status !== "In Review") throw new Error("Admin workflow update failed.");
    for (const post of [opened, updated]) {
      checkPublicPost(post);
      assert.equal(post.isMine, false);
    }
    const refreshed = await json(await request("/api/dashboard", {}, studentToken));
    refreshed.posts.forEach(checkPublicPost);
    const mine = refreshed.posts.filter(post => post.isMine);
    assert.deepEqual(mine.map(post => post.id).sort(), [existing.id, thread.id, report.id].sort());
    assert.equal(mine.find(post => post.id === report.id).status, "In Review");

    const telemetry = await json(await request("/api/admin/telemetry", {}, adminToken));
    if (telemetry.rbac.status !== "Enforced" || telemetry.ipc.channels < 4) {
      throw new Error("Director telemetry is incomplete.");
    }

    const removedSubscription = await request("/api/subscription/select", {
      method: "POST",
      body: JSON.stringify({ plan: "12-Month Annual Enterprise" })
    }, adminToken);
    if (removedSubscription.status !== 404) throw new Error("The removed subscription endpoint is still available.");

    const customLogin = await checkMemberSignup();
    const ownerChallenge = await json(await submit("/api/organizations/onboard", {
      name: "Different Name", shortName: "DN", type: "University", domain: "nu.edu.pk",
      adminName: "Workspace Owner", adminEmail: ownerEmail
    }));
    const ownerLogin = await verify(ownerEmail, ownerChallenge);
    const ownerDashboard = await json(await request("/api/dashboard", {}, ownerLogin.token));
    assert.deepEqual(ownerDashboard.organization, dashboard.organization);
    if (!ownerLogin.user.isOwner || ownerLogin.user.role !== "admin") {
      throw new Error("The approved owner does not have owner and administrator permissions.");
    }
    const accountsPath = "/api/owner/accounts";
    const legacyPath = `${accountsPath}/${legacyAdmin.user.id}`;
    const accessChange = disabled => ({ method: "PATCH", body: JSON.stringify({ disabled }) });
    const nonOwnerRequests = await Promise.all([
      request(accountsPath),
      request(accountsPath, {}, studentToken),
      request(accountsPath, {}, adminToken),
      request(legacyPath, accessChange(true), adminToken)
    ]);
    if (nonOwnerRequests[0].status !== 401 || nonOwnerRequests.slice(1).some(response => response.status !== 403)) {
      throw new Error("Account review or removal was accessible to a non-owner.");
    }

    const accounts = await json(await request(accountsPath, {}, ownerLogin.token));
    const legacyAccount = accounts.find(account => account.id === legacyAdmin.user.id);
    const duplicateName = accounts.find(account => account.id === sameDomainLogin.user.id);
    if (!legacyAccount?.wasLegacyAdmin || !duplicateName?.createdAt || duplicateName.emailVerifiedAt
      || duplicateName.name !== legacyAccount.name || duplicateName.email === legacyAccount.email
      || accounts.some(account => !account.email.endsWith("@nu.edu.pk"))) {
      throw new Error("Owner roster did not distinguish legacy admin and same-name signups within the workspace.");
    }
    const crossWorkspace = await request(`${accountsPath}/${customLogin.user.id}`, accessChange(true), ownerLogin.token);
    const protectedAdmin = await request(`${accountsPath}/${adminLogin.user.id}`, accessChange(true), ownerLogin.token);
    if (crossWorkspace.status !== 404 || protectedAdmin.status !== 403) {
      throw new Error("An owner could remove a protected admin or a different workspace's account.");
    }

    const legacyEmail = legacyAccount.email;
    const legacyCode = await json(await request("/api/auth/request-code", {
      method: "POST",
      body: JSON.stringify({ email: legacyEmail, name: legacyAccount.name })
    }));
    const removed = await json(await request(legacyPath, accessChange(true), ownerLogin.token));
    const persisted = JSON.parse(fs.readFileSync(databasePath, "utf8"));
    const removedRecord = persisted.users.find(account => account.id === legacyAccount.id);
    if (!removed.disabledAt || removedRecord?.disabledAt !== removed.disabledAt || removedRecord.disabledBy !== ownerLogin.user.id
      || !persisted.posts.some(post => post.authorId === legacyAccount.id)) {
      throw new Error("Account removal was not saved with the original account and posts intact.");
    }
    const blockedLogin = await json(await request("/api/auth/request-code", {
      method: "POST",
      body: JSON.stringify({ email: legacyEmail, name: "Different name" })
    }));
    const blockedVerify = await request("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify({ email: legacyEmail, code: legacyCode.demoCode })
    });
    const revokedSession = await request("/api/dashboard", {}, legacyAdmin.token);
    if (blockedLogin.demoCode || blockedVerify.status !== 400 || revokedSession.status !== 401) {
      throw new Error("An account with removed access could still obtain or use a session.");
    }

    const restored = await json(await request(legacyPath, accessChange(false), ownerLogin.token));
    const restoredLogin = await loginWithVerifiedEmail(legacyEmail, legacyAccount.name);
    const oldSession = await request("/api/dashboard", {}, legacyAdmin.token);
    if (restored.disabledAt || restoredLogin.user.id !== legacyAccount.id || restoredLogin.user.role !== "student"
      || oldSession.status !== 401) {
      throw new Error("Restored accounts must use fresh verification and keep their original member record.");
    }

    console.log("✓ Server health and the static logo are available");
    console.log("✓ Demo role-switch login is unavailable");
    console.log("✓ Member signup requires an active admin, including on seeded and pending workspaces");
    console.log("✓ University and workplace accounts match exact domains, including registered student subdomains");
    console.log("✓ Login cannot create accounts and duplicate signups are rejected");
    console.log("✓ Endorsements count once per account across concurrent requests and sessions");
    console.log("✓ Signing out revokes only the selected session");
    console.log("✓ My Activity distinguishes personal threads and complaints without exposing account IDs");
    console.log("✓ A same-domain member using the administrator's name receives member access");
    console.log("✓ Previously assigned admin roles require explicit approval");
    console.log("✓ A newly approved administrator can use an existing member account");
    console.log("✓ Student dashboard returns protected aliases");
    console.log("✓ Identity vault rejects member access");
    console.log("✓ Students request communities and administrators approve their creation");
    console.log("✓ Administrators create approved communities while students remain request-only");
    console.log("✓ Complaints stay complaint-only and turn opened after admin review");
    console.log("✓ Admin can review identities and update report status");
    console.log("✓ Director-only OS telemetry reports healthy system controls");
    console.log("✓ Subscription and pilot data/endpoints are removed");
    console.log("✓ New workspace onboarding requires the exact approved email");
    console.log("✓ Custom university names and flexible institutional email formats are supported");
    console.log("✓ Only workspace owners can review and manage accounts under their own domain");
    console.log("✓ Removing access revokes sessions and sign-ins while preserving account history");
    console.log("✓ Restored accounts need a fresh verification code");
  } finally {
    child.kill();
    await new Promise(resolve => child.once("exit", resolve));
    if (fs.existsSync(databasePath)) fs.unlinkSync(databasePath);
  }
}

run().catch(error => {
  console.error("Smoke test failed:", error.message);
  process.exitCode = 1;
});
