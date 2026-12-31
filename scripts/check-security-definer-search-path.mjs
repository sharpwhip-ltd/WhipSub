import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const directory = "supabase/migrations";
const files = readdirSync(directory).filter(name => name.endsWith(".sql")).sort();
const functions = new Map();

for (const file of files) {
  const sql = readFileSync(join(directory, file), "utf8");
  const createPattern = /create\s+(?:or\s+replace\s+)?function\s+([a-z0-9_."]+)\s*\(/gi;
  for (const match of sql.matchAll(createPattern)) {
    const start = match.index;
    const bodyStart = sql.indexOf("as $$", start);
    assert.ok(bodyStart >= 0, `Could not find function body delimiter in ${file}: ${match[1]}`);
    const header = sql.slice(start, bodyStart);
    const name = match[1].replaceAll('"', "").toLowerCase();
    if (/\bsecurity\s+definer\b/i.test(header)) {
      const path = header.match(/set\s+search_path\s*=\s*([^\n]+)/i)?.[1]?.trim() ?? null;
      functions.set(name, { file, securityDefiner: true, path });
    } else if (!functions.has(name)) {
      functions.set(name, { file, securityDefiner: false, path: null });
    }
  }

  const alterPattern = /alter\s+function\s+([a-z0-9_."]+)\s*\([\s\S]*?\)\s+set\s+search_path\s*=\s*([^;]+);/gi;
  for (const match of sql.matchAll(alterPattern)) {
    const name = match[1].replaceAll('"', "").toLowerCase();
    const existing = functions.get(name);
    if (existing?.securityDefiner) existing.path = match[2].trim();
  }
}

const privileged = [...functions.entries()].filter(([, value]) => value.securityDefiner);
assert.ok(privileged.length > 0, "Expected to find SECURITY DEFINER functions in migrations");

for (const [name, value] of privileged) {
  assert.ok(value.path, `${name} in ${value.file} must declare or inherit an explicit search_path`);
  assert.ok(value.path === "''" || value.path.split(",")[0].trim().toLowerCase() === "pg_catalog",
    `${name} in ${value.file} must use an empty search_path or put pg_catalog first (found: ${value.path})`);
}

console.log(`WhipSub SECURITY DEFINER search-path contract passed for ${privileged.length} functions.`);
