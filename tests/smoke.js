const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const port = 3300 + Math.floor(Math.random() * 400);
const root = path.resolve(__dirname, "..");
const databasePath = path.join(root, "data", `test-db-${crypto.randomUUID()}.json`);
const baseUrl = `http://127.0.0.1:${port}`;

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

async function run() {
  const child = spawn(process.execPath, [path.join(root, "server.js")], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_FILE: databasePath },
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

    const studentLogin = await json(await request("/api/auth/demo", {
      method: "POST",
      body: JSON.stringify({ role: "student", mode: "campus" })
    }));
    const studentToken = studentLogin.token;

    const dashboard = await json(await request("/api/dashboard", {}, studentToken));
    if (dashboard.user.role !== "student" || dashboard.communities.length < 4) {
      throw new Error("Student dashboard payload is incomplete.");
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

    const adminLogin = await json(await request("/api/auth/demo", {
      method: "POST",
      body: JSON.stringify({ role: "admin", mode: "campus" })
    }));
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

    const telemetry = await json(await request("/api/admin/telemetry", {}, adminToken));
    if (telemetry.rbac.status !== "Enforced" || telemetry.ipc.channels < 4) {
      throw new Error("Director telemetry is incomplete.");
    }

    const plan = await json(await request("/api/subscription/select", {
      method: "POST",
      body: JSON.stringify({ plan: "12-Month Annual Enterprise" })
    }, adminToken));
    if (plan.subscription.plan !== "12-Month Annual Enterprise") throw new Error("Plan selection failed.");

    const customWorkspace = await json(await request("/api/organizations/onboard", {
      method: "POST",
      body: JSON.stringify({
        name: "Iqra Test University",
        shortName: "ITU",
        domain: "iqra-test.edu.pk",
        adminName: "Test Director",
        adminEmail: "name.104.isb@iqra-test.edu.pk",
        type: "University"
      })
    }));
    const customLogin = await json(await request("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify({ email: "name.104.isb@iqra-test.edu.pk", code: customWorkspace.demoCode })
    }));
    const customDashboard = await json(await request("/api/dashboard", {}, customLogin.token));
    if (customDashboard.organization.name !== "Iqra Test University" || customDashboard.organization.domains[0] !== "iqra-test.edu.pk" || customDashboard.user.role !== "admin") {
      throw new Error("Custom institution-domain onboarding failed.");
    }

    console.log("✓ Server health and the static logo are available");
    console.log("✓ Student dashboard returns protected aliases");
    console.log("✓ Identity vault rejects member access");
    console.log("✓ Students request communities and administrators approve their creation");
    console.log("✓ Administrators create approved communities while students remain request-only");
    console.log("✓ Complaints stay complaint-only and turn opened after admin review");
    console.log("✓ Admin can review identities and update report status");
    console.log("✓ Director-only OS telemetry reports healthy system controls");
    console.log("✓ Subscription selection works for administrators");
    console.log("✓ Custom university names and flexible institutional email formats are supported");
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
