// Boost-X entry program: validates POSTS.json and copies it to the output
// directory. Node 22, standard library only, no network access.
//
// The house reads POSTS.json from the repository itself; this program only
// has to run cleanly twice and write the same bytes both times. The checks
// below mirror the bounty gate so a malformed list fails loudly here first
// instead of at submission time. Output is deterministic: the copy is a
// byte-for-byte clone of the source file, and nothing time-based is written.

import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MAX_POSTS = 4;

// Accepts the address forms the house reads: x.com or twitter.com, with an
// optional www./mobile. prefix, or the /i/web/status/<id> form.
const POST_URL =
  /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:i\/web\/status\/(\d+)|([A-Za-z0-9_]{1,15})\/status\/(\d+))(?:[?#].*)?$/;

function parsePosts(raw: string): string[] {
  const data: unknown = JSON.parse(raw);
  if (typeof data !== "object" || data === null || !("posts" in data)) {
    throw new Error('POSTS.json must be an object with a "posts" list');
  }
  const posts = (data as { posts: unknown }).posts;
  if (!Array.isArray(posts)) {
    throw new Error('"posts" must be a list of post addresses');
  }
  if (posts.length < 1 || posts.length > MAX_POSTS) {
    throw new Error(`"posts" must name 1 to ${MAX_POSTS} posts, got ${posts.length}`);
  }
  return posts.map((entry, index) => {
    if (typeof entry !== "string") {
      throw new Error(`posts[${index}] is not a string`);
    }
    return entry;
  });
}

function canonicalId(url: string): { id: string; handle: string | null } {
  const match = POST_URL.exec(url.trim());
  if (match === null) {
    throw new Error(`not an X post address: ${url}`);
  }
  return { id: match[1] ?? match[3], handle: match[2] ?? null };
}

function main(): void {
  const repoDir = process.env.MAKEFUN_BOT_DIR ?? ".";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const sourcePath = join(repoDir, "POSTS.json");

  if (!existsSync(sourcePath)) {
    throw new Error(`POSTS.json not found at ${sourcePath}`);
  }

  const raw = readFileSync(sourcePath, "utf8");
  const posts = parsePosts(raw);

  const seenIds = new Set<string>();
  let account: string | null = null;
  for (const url of posts) {
    const { id, handle } = canonicalId(url);
    if (seenIds.has(id)) {
      throw new Error(`post ${id} is named more than once`);
    }
    seenIds.add(id);
    if (handle !== null) {
      const lowered = handle.toLowerCase();
      if (account === null) {
        account = lowered;
      } else if (account !== lowered) {
        throw new Error("all posts must come from one X account");
      }
    }
  }

  mkdirSync(outputDir, { recursive: true });
  const targetPath = join(outputDir, "POSTS.json");
  copyFileSync(sourcePath, targetPath);

  const copied = readFileSync(targetPath);
  if (!copied.equals(Buffer.from(raw, "utf8"))) {
    throw new Error("copied POSTS.json differs from the source bytes");
  }

  console.log(`POSTS.json ok: ${posts.length} post(s) copied`);
}

main();
