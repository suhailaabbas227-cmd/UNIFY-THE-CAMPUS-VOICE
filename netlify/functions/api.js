const os = require("node:os");
const path = require("node:path");
const serverless = require("serverless-http");

// Netlify's deployed filesystem is read-only except for /tmp. This keeps the
// course prototype writable during the lifetime of a warm function instance.
process.env.DATA_FILE ||= path.join(os.tmpdir(), "unify-campus-voice-db.json");

const server = require("../../server");

exports.handler = serverless(server);
