const assert = require("node:assert/strict");

async function run() {
  const email = "director@restore.example.edu";
  const organization = {
    id: "org-restore",
    name: "Restored University",
    shortName: "RU",
    type: "University",
    domains: ["restore.example.edu"],
    accent: "#2563EB"
  };
  const user = {
    id: "usr-restored",
    name: "Test Director",
    email,
    organizationId: organization.id,
    role: "admin",
    alias: "@Restored_01"
  };
  process.env.UNIFY_WORKSPACE_RESTORE = JSON.stringify({ organization, user });
  process.env.APPROVED_ADMIN_EMAILS = email;
  process.env.WORKSPACE_OWNER_EMAILS = "";
  process.env.RESEND_API_KEY = "test-email-key";
  process.env.AUTH_FROM_EMAIL = "UNIFY <test@example.edu>";

  const { setEnvironmentContext } = await import("@netlify/blobs");
  setEnvironmentContext({
    siteID: "test-site",
    token: "test-blob-key",
    edgeURL: "https://cached.blobs.example",
    uncachedEdgeURL: "https://strong.blobs.example"
  });

  let saved;
  let version = 0;
  let code;
  let expectedRecipient = email;
  let conflictOnNextWrite = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.hostname === "api.resend.com") {
      const message = JSON.parse(options.body);
      assert.deepEqual(message.to, [expectedRecipient]);
      code = message.text.match(/\b\d{6}\b/)?.[0];
      return Response.json({ id: "test-message" });
    }
    assert.equal(url.hostname, "strong.blobs.example");
    assert.ok(url.pathname.endsWith("/workspace-state"));
    const method = options.method?.toUpperCase() || "GET";
    const etag = `"${version}"`;
    if (method === "GET") return saved
      ? new Response(saved, { headers: { etag } })
      : new Response(null, { status: 404 });

    assert.equal(method, "PUT");
    const headers = new Headers(options.headers);
    if (saved) assert.equal(headers.get("if-match"), etag);
    else assert.equal(headers.get("if-none-match"), "*");
    if (conflictOnNextWrite) {
      conflictOnNextWrite = false;
      return new Response(null, { status: 412 });
    }
    saved = options.body;
    version += 1;
    return new Response(null, { status: 200, headers: { etag: `"${version}"` } });
  };

  try {
    const { default: handler } = await import("../netlify/functions/api.mjs");
    const request = (path, body, token) => handler(new Request(`https://unify-test.netlify.app${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined
    }));

    const restored = await request("/api/organizations");
    assert.equal(restored.status, 200);
    assert.ok((await restored.json()).some(item => item.id === organization.id));
    assert.ok(JSON.parse(saved).database.users.some(item => item.id === user.id));

    delete process.env.UNIFY_WORKSPACE_RESTORE;
    const challenge = await request("/api/auth/request-code", { email, name: user.name });
    assert.equal(challenge.status, 200);
    assert.match(code, /^\d{6}$/);
    assert.equal((await challenge.json()).demoCode, undefined);

    conflictOnNextWrite = true;
    const conflict = await request("/api/auth/verify", { email, code });
    assert.equal(conflict.status, 409);
    const verified = await request("/api/auth/verify", { email, code });
    assert.equal(verified.status, 200);
    const login = await verified.json();
    assert.equal(login.user.id, user.id);
    assert.equal(login.user.role, "admin");
    assert.ok(!saved.includes(login.token));
    assert.equal((await request("/api/auth/verify", { email, code })).status, 400);

    const dashboard = await request("/api/dashboard", undefined, login.token);
    assert.equal(dashboard.status, 200);
    assert.equal((await dashboard.json()).organization.id, organization.id);
    assert.equal((await request("/api/admin/identities", undefined, login.token)).status, 200);

    const thread = await (await request("/api/posts", {
      communityId: "general-townhall", title: "Campus update", content: "The library opens at 9 am."
    }, login.token)).json();
    const endorse = () => request(`/api/posts/${thread.id}/upvote`, {}, login.token);
    assert.equal((await endorse()).status, 200);
    const afterVote = version;
    assert.equal((await (await endorse()).json()).upvotes, 1);
    assert.equal(version, afterVote);
    const refreshed = await (await request("/api/dashboard", undefined, login.token)).json();
    const post = refreshed.posts.find(item => item.id === thread.id);
    assert.equal(post.isMine, true);
    assert.equal(post.endorsed, true);
    assert.equal(post.upvotes, 1);
    assert.ok(!("endorsedBy" in post));

    const signup = { intent: "signup", type: "University", email: "student.42@restore.example.edu", name: "Test Member", role: "admin" };
    expectedRecipient = signup.email;
    const requestMemberCode = async () => {
      code = undefined;
      assert.equal((await request("/api/auth/request-code", signup)).status, 200);
      assert.match(code, /^\d{6}$/);
    };
    const setAdminDisabled = disabled => {
      const snapshot = JSON.parse(saved);
      snapshot.database.users.find(account => account.id === user.id).disabledAt = disabled ? new Date().toISOString() : null;
      saved = JSON.stringify(snapshot);
      version += 1;
    };
    const verifyMember = () => request("/api/auth/verify", { email: signup.email, code, role: "admin" });
    await requestMemberCode();
    setAdminDisabled(true);
    const denied = await verifyMember();
    assert.equal(denied.status, 403);
    assert.match((await denied.json()).error, /no admin account/i);
    assert.ok(!JSON.parse(saved).database.users.some(account => account.email === signup.email));

    setAdminDisabled(false);
    await requestMemberCode();
    const registered = await verifyMember();
    assert.equal(registered.status, 200);
    const member = await registered.json();
    assert.equal(member.user.organizationId, organization.id);
    assert.equal(member.user.role, "student");
    assert.equal((await request("/api/admin/identities", undefined, member.token)).status, 403);
    console.log("✓ Member signup rechecks the restored workspace's active admin before creating an account");
    console.log("✓ Netlify retains endorsements and ignores repeat votes without rewriting the workspace");
    console.log("✓ Netlify restores the workspace and shares OTPs and sessions across requests");
    console.log("✓ Conflicting writes cannot overwrite the saved workspace");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
