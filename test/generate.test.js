// node --test
//
// With SEND_VALIDATE=/path/to/send/sandbox/validate.ts the generated sends are
// also checked by Edge Send's own validator.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { CATALOG, UPSTREAM_OWNER } from "../assets/catalog.js";
import { generate, problems } from "../assets/generate.js";

const item = (entry, more = {}) => ({ key: entry.repo.toLowerCase(), owner: UPSTREAM_OWNER, repo: entry.repo, script: entry.script, enabled: true, mode: "commit", branch: "main", targetOwner: "", targetRepo: entry.repo, pullRequest: false, every: 15, unit: "minutes", id: "", ...more });
const config = (items, more = {}) => ({ owner: "acme", credential: "GITHUB_TOKEN", items, ...more });

test("a commit watcher asks for the branch and hands the commit over", () => {
  const [send] = generate(config([item(CATALOG[0])]));
  assert.equal(send.id, "sync-chancela");
  assert.equal(send.url, "https://api.github.com/repos/acme/Chancela/dispatches");
  assert.equal(send.condition.url, "https://api.github.com/repos/Moljud-Open-Source/Chancela/branches/main");
  assert.deepEqual(send.condition.expect, { status: 200, body: [{ field: "commit.sha", is: "changed" }] });
  assert.deepEqual(JSON.parse(send.body), { event_type: "sync", client_payload: { script: "chancela", ref: "{{condition.body.commit.sha}}" } });
  assert.equal(send.headers.Authorization, "Bearer {{GITHUB_TOKEN}}");
  assert.deepEqual(send.recurrence, { every: 15, unit: "minutes" });
});

test("a release watcher asks for the last release and hands the tag over", () => {
  const [send] = generate(config([item(CATALOG[1], { mode: "release", pullRequest: true, targetOwner: "other", targetRepo: "my-send", every: 1, unit: "hours" })], { credential: "GH_SYNC" }));
  assert.equal(send.url, "https://api.github.com/repos/other/my-send/dispatches");
  assert.equal(send.condition.url, "https://api.github.com/repos/Moljud-Open-Source/send/releases/latest");
  assert.deepEqual(JSON.parse(send.body).client_payload, { script: "send", ref: "{{condition.body.tag_name}}", pull_request: true });
  assert.equal(send.condition.headers.Authorization, "Bearer {{GH_SYNC}}");
  assert.equal(send.id, "sync-my-send");
});

test("only enabled repositories become sends, each with its own id", () => {
  const sends = generate(config(CATALOG.map((entry, index) => item(entry, { enabled: index !== 2 }))));
  assert.equal(sends.length, CATALOG.length - 1);
  assert.equal(new Set(sends.map((send) => send.id)).size, sends.length);
});

test("what is wrong is said, and nothing is generated", () => {
  assert.match(problems(config([])).at(0).message, /ao menos um/);
  assert.ok(problems(config([item(CATALOG[0])], { owner: "" })).length > 0);
  assert.ok(problems(config([item(CATALOG[0])], { credential: "token" })).length > 0);
  assert.ok(problems(config([item(CATALOG[0]), item(CATALOG[1], { id: "sync-chancela" })])).some((problem) => /repetido/.test(problem.message)));
  assert.ok(problems(config([item(CATALOG[0])], { owner: UPSTREAM_OWNER })).some((problem) => /próprio/.test(problem.message)));
  assert.ok(problems(config([item(CATALOG[0], { every: 0 })])).length > 0);
  assert.throws(() => generate(config([])));
});

test("Edge Send accepts every generated send", { skip: !process.env.SEND_VALIDATE && "set SEND_VALIDATE to run" }, async () => {
  const { checkSpec } = await import(pathToFileURL(process.env.SEND_VALIDATE).href);
  const items = CATALOG.flatMap((entry) => [item(entry), item(entry, { mode: "release", pullRequest: true, id: `r-${entry.script}`, unit: "days" })]);
  for (const send of generate(config(items))) assert.deepEqual(checkSpec(send).fields, undefined, send.id);
});
