const fs = require("node:fs");
const path = require("node:path");

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.error("Usage: node tools/export-workspace-account.js <institutional-email>");
  process.exit(1);
}

const databasePath = process.env.DATA_FILE || path.join(__dirname, "..", "data", "db.json");
const database = JSON.parse(fs.readFileSync(databasePath, "utf8"));
const account = database.users.find(user => user.email.trim().toLowerCase() === email);
const workspace = database.organizations.find(organization => organization.id === account?.organizationId);
if (!workspace) {
  console.error("No saved workspace account matches this email.");
  process.exit(1);
}

const { id, name, shortName, type, domains, accent } = workspace;
const { id: userId, name: userName, alias, role, createdAt, emailVerifiedAt, disabledAt, disabledBy } = account;
console.log(JSON.stringify({
  organization: { id, name, shortName, type, domains, accent },
  user: {
    id: userId, name: userName, email, organizationId: id, alias,
    role, createdAt, emailVerifiedAt, disabledAt, disabledBy
  }
}));
