// SPDX-License-Identifier: MIT
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { saveMemory, readMemory, parseMemory, boundedIndex, buildInjection, safeFile, readIndex, projectSlug } from "./lib.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "pimem-"));
const mem = { title: "Prefer tabs", description: "User prefers tabs: always", type: "user", body: "Use tabs. See [[other-note]]." };

test("index injection respects the size cap", () => {
  const dir = tmp();
  for (let i = 0; i < 60; i++) saveMemory(dir, { ...mem, title: `Note number ${i}`, description: "d".repeat(80) });
  const out = boundedIndex(readIndex(dir), 1000);
  assert.ok(out.length <= 1000 + 200);
  assert.match(out, /index truncated: \d+ more entries/);
  const inj = buildInjection({ piDir: dir, cap: 500 });
  assert.match(inj, /Persistent memory/);
  assert.ok(inj.length < 1500);
  assert.match(buildInjection({ piDir: tmp() }), /no memories yet/);
});

test("claude dir is injected only when given, and read-only via readMemory", () => {
  const piDir = tmp(), cl = tmp();
  fs.writeFileSync(path.join(cl, "MEMORY.md"), "- [X](x.md) — hook\n");
  fs.writeFileSync(path.join(cl, "x.md"), "---\nname: x\n---\nhello");
  assert.doesNotMatch(buildInjection({ piDir }), /Claude Code memory/);
  assert.match(buildInjection({ piDir, claudeDir: cl }), /Claude Code memory[\s\S]*\[X\]\(x\.md\)/);
  assert.match(readMemory("x", [piDir, cl]), /hello/);
  saveMemory(piDir, mem);
  assert.ok(!fs.existsSync(path.join(cl, "prefer-tabs.md")));
});

test("save then update leaves one file and one index line", () => {
  const dir = tmp();
  assert.equal(saveMemory(dir, mem).created, true);
  const r = saveMemory(dir, { ...mem, body: "Changed.", hook: "new hook" });
  assert.equal(r.created, false);
  const lines = readIndex(dir).split("\n").filter(Boolean);
  assert.equal(lines.length, 1);
  assert.equal(lines[0], "- [Prefer tabs](prefer-tabs.md) — new hook");
  assert.equal(fs.readdirSync(dir).filter((f) => f !== "MEMORY.md").length, 1);
  assert.match(readMemory("prefer-tabs", [dir]), /Changed\./);
  // pre-existing duplicate lines are collapsed
  fs.appendFileSync(path.join(dir, "MEMORY.md"), "- [Prefer tabs](prefer-tabs.md) — dup\n- [Other](other.md) — o\n");
  saveMemory(dir, mem);
  const l2 = readIndex(dir).split("\n").filter(Boolean);
  assert.equal(l2.filter((l) => l.includes("(prefer-tabs.md)")).length, 1);
  assert.equal(l2.length, 2);
});

test("frontmatter is valid and matches Claude's format", () => {
  const dir = tmp();
  saveMemory(dir, { ...mem, description: 'Has: colon, "quotes" and\nnewline' });
  const txt = fs.readFileSync(path.join(dir, "prefer-tabs.md"), "utf8");
  assert.match(txt, /^---\nname: prefer-tabs\ndescription: .+\nmetadata:\n  node_type: memory\n  type: user\n---\n\nUse tabs\./);
  const p = parseMemory(txt);
  assert.equal(p.name, "prefer-tabs");
  assert.equal(p.description, 'Has: colon, "quotes" and newline');
  assert.equal(p.type, "user");
  assert.match(p.body, /\[\[other-note\]\]/);
  assert.throws(() => saveMemory(dir, { ...mem, type: "bogus" }), /type must be/);
  assert.throws(() => saveMemory(dir, { ...mem, body: " " }), /body is required/);
  assert.equal(parseMemory("no frontmatter"), null);
});

test("path confinement", () => {
  const root = tmp();
  const dir = path.join(root, "mem");
  fs.mkdirSync(dir);
  for (const bad of ["../x", "..", "a/b", "/etc/passwd", "x\0y", ".hidden", "", "MEMORY", "..%2fx", "a\\b"]) {
    assert.throws(() => safeFile(dir, bad), undefined, bad);
    assert.throws(() => readMemory(bad, [dir]), undefined, bad);
  }
  // titles with traversal become harmless slugs inside the dir
  const r = saveMemory(dir, { ...mem, title: "../../escape" });
  assert.equal(r.file, "escape.md");
  assert.ok(fs.existsSync(path.join(dir, "escape.md")));
  assert.ok(!fs.existsSync(path.join(root, "escape.md")));
  assert.throws(() => saveMemory(dir, { ...mem, title: "../.." }), /letters or digits/);
  // symlink pointing outside is refused
  const outside = path.join(root, "secret.md");
  fs.writeFileSync(outside, "secret");
  fs.symlinkSync(outside, path.join(dir, "link.md"));
  assert.throws(() => readMemory("link", [dir]), /escapes/);
  assert.throws(() => saveMemory(dir, { ...mem, title: "link" }), /escapes/);
  assert.equal(fs.readFileSync(outside, "utf8"), "secret");
});

test("project slug matches Claude's scheme", () => {
  assert.equal(projectSlug("/home/alice/src"), "-home-alice-src");
  assert.equal(projectSlug("/work/my.repo"), "-work-my-repo");
});
