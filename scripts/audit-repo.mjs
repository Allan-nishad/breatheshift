import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const MAX_REPO_BYTES = 10 * 1024 * 1024; // 10 MB official limit
const TARGET_REPO_BYTES = 5 * 1024 * 1024; // 5 MB internal target
const PROHIBITED_PREFIXES = [
  "node_modules/",
  ".next/",
  ".netlify/",
  "out/",
  "build/",
  "coverage/",
  "playwright-report/",
];
const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z\-_]{35}/, // Google API key pattern
  /sk-[0-9A-Za-z]{20,}/,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
];

function run(cmd) {
  try {
    return execSync(cmd, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

const trackedFilesRaw = run("git ls-files");
const trackedFiles = trackedFilesRaw ? trackedFilesRaw.split(/\r?\n/).filter(Boolean) : [];

let totalTrackedBytes = 0;
const largeFiles = [];
const prohibitedTracked = [];
const secretFindings = [];

for (const relPath of trackedFiles) {
  for (const prefix of PROHIBITED_PREFIXES) {
    if (relPath.startsWith(prefix)) {
      prohibitedTracked.push(relPath);
    }
  }

  const absPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(absPath)) continue;
  const stat = fs.statSync(absPath);
  totalTrackedBytes += stat.size;
  if (stat.size > 250 * 1024) {
    largeFiles.push({ path: relPath, bytes: stat.size });
  }

  // Scan text-like files for accidental secrets
  if (stat.size < 512 * 1024 && !relPath.endsWith(".png") && !relPath.endsWith(".ico")) {
    const content = fs.readFileSync(absPath, "utf8");
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.test(content)) {
        secretFindings.push({ path: relPath, pattern: pattern.source });
      }
    }
  }
}

const localBranches = run("git branch --format=%(refname:short)").split(/\r?\n/).filter(Boolean);
const remoteBranches = run("git branch -r --format=%(refname:short)").split(/\r?\n/).filter(Boolean);

const report = {
  trackedFileCount: trackedFiles.length,
  totalTrackedBytes,
  totalTrackedMB: Number((totalTrackedBytes / (1024 * 1024)).toFixed(3)),
  within10MBLimit: totalTrackedBytes < MAX_REPO_BYTES,
  within5MBTarget: totalTrackedBytes < TARGET_REPO_BYTES,
  largeFiles,
  prohibitedTracked,
  secretFindings,
  localBranches,
  remoteBranches,
};

console.log(JSON.stringify(report, null, 2));

if (!report.within10MBLimit || prohibitedTracked.length > 0 || secretFindings.length > 0) {
  process.exit(1);
}
