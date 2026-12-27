import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CREATE_DIST = resolve(__dirname, "..", "dist", "create.js");

test("parseArgs accepts the basic positional form (id only)", async () => {
  const { parseArgs } = await import(CREATE_DIST);
  const r = parseArgs(["github/issues"]);
  assert.equal(r.site, "github");
  assert.equal(r.name, "issues");
  assert.equal(r.variant, "read");
  assert.equal(r.force, false);
  assert.equal(r.help, false);
  assert.match(r.description, /github\/issues/);
});

test("parseArgs accepts <id> \"<description>\"", async () => {
  const { parseArgs } = await import(CREATE_DIST);
  const r = parseArgs(["github/issues", "List issues for a repo"]);
  assert.equal(r.description, "List issues for a repo");
});

test("parseArgs --write switches to write variant", async () => {
  const { parseArgs } = await import(CREATE_DIST);
  const r = parseArgs(["gmail/send", "Send mail", "--write"]);
  assert.equal(r.variant, "write");
});

test("parseArgs --variant write equivalent to --write", async () => {
  const { parseArgs } = await import(CREATE_DIST);
  const r = parseArgs(["x/y", "desc", "--variant", "write"]);
  assert.equal(r.variant, "write");
});

test("parseArgs rejects invalid --variant", async () => {
  const { parseArgs } = await import(CREATE_DIST);
  assert.throws(
    () => parseArgs(["x/y", "desc", "--variant", "execute"]),
    /must be "read" or "write"/,
  );
});

test("parseArgs rejects malformed identifier", async () => {
  const { parseArgs } = await import(CREATE_DIST);
  assert.throws(
    () => parseArgs(["GitHub/Trending"]),
    /invalid identifier/,
  );
  assert.throws(
    () => parseArgs(["just-one-segment"]),
    /invalid identifier/,
  );
});

test("parseArgs accepts --help with no positional args", async () => {
  const { parseArgs } = await import(CREATE_DIST);
  const r = parseArgs(["--help"]);
  assert.equal(r.help, true);
});

test("buildStarterPlan (read) produces a v2 Plan with no envelope", async () => {
  const { buildStarterPlan, validateV2Plan } = await import(CREATE_DIST);
  const plan = buildStarterPlan({
    site: "github",
    name: "issues",
    description: "List issues",
    variant: "read",
  });
  // Structural v2 invariants
  const r = validateV2Plan(plan);
  assert.equal(
    r.ok,
    true,
    `starter plan must validate. Failures: ${JSON.stringify(r.failures)}`,
  );
  // Spot checks
  assert.deepEqual(plan.id, { site: "github", name: "issues" });
  assert.equal(plan.requires.runtime, "extension");
  assert.equal(typeof plan.return, "string");
  assert.ok(Array.isArray(plan.observe));
  assert.equal(plan.observe[0].op, "nav");
  assert.equal(plan.observe[1].op, "fetch");
  assert.equal(plan.observe[1].credentials, "page-session");
  assert.match(plan.observe[1].url, /\{\{args\.someArg\}\}/);
  assert.equal(plan.observe[1].save, "item");
  assert.match(plan.return, /observe\.item/);
  assert.equal(plan.must[0].moment, "post_return");
  assert.match(plan.must[0].holds, /result\.data\.id == args\.someArg/);
  // No v1 fields
  assert.equal(plan["@context"], undefined);
  assert.equal(plan.body, undefined);
  assert.equal(plan.intent, undefined);
  assert.equal(plan.legacy, undefined);
  assert.equal(plan.generator, undefined);
  // Read variant: act/key absent
  assert.equal(plan.act, undefined);
  assert.equal(plan.key, undefined);
});

test("buildStarterPlan (write) emits act + key", async () => {
  const { buildStarterPlan, validateV2Plan } = await import(CREATE_DIST);
  const plan = buildStarterPlan({
    site: "gmail",
    name: "send",
    description: "Send mail",
    variant: "write",
  });
  const r = validateV2Plan(plan);
  assert.equal(
    r.ok,
    true,
    `write starter must validate. Failures: ${JSON.stringify(r.failures)}`,
  );
  assert.ok(Array.isArray(plan.act));
  for (const phase of [plan.observe, plan.act, plan.confirm]) {
    assert.deepEqual(phase.map(op => op.op), ["nav", "fetch"]);
    assert.equal(new URL(phase[0].url).origin, new URL(phase[1].url).origin);
  }
  assert.equal(plan.act[1].method, "POST");
  assert.equal(plan.confirm[1].method, "GET");
  assert.equal(plan.must[0].moment, "post_act");
  assert.match(plan.must[0].holds, /confirm\.item\.id == args\.someArg/);
  assert.match(plan.must[0].holds, /confirm\.item\.state/);
  assert.equal(typeof plan.key, "string");
  assert.equal(typeof plan.dedup_ttl_seconds, "number");
});

test("validateV2Plan rejects v1 W3C envelope shapes", async () => {
  const { validateV2Plan } = await import(CREATE_DIST);
  const v1 = {
    "@context": ["http://www.w3.org/ns/anno.jsonld"],
    type: "Annotation",
    body: { type: "tap:ExecutionPlan", site: "x", name: "y", ops: [] },
  };
  const r = validateV2Plan(v1);
  assert.equal(r.ok, false);
  assert.ok(r.failures.some((f) => /@context/.test(f)));
});

test("validateV2Plan rejects forbidden op:exec", async () => {
  const { validateV2Plan } = await import(CREATE_DIST);
  const bad = {
    id: { site: "x", name: "y" },
    return: "$1",
    observe: [{ op: "exec", fn: "() => 1" }],
  };
  const r = validateV2Plan(bad);
  assert.equal(r.ok, false);
  assert.ok(r.failures.some((f) => /forbidden v1 op/.test(f)));
});

test("compiled CLI writes both starters, keeps notes and supports the original exports", async t => {
  const { buildStarterFlow, validateV2Flow, buildStarterPlan, validateV2Plan } = await import(CREATE_DIST);
  assert.equal(buildStarterFlow, buildStarterPlan);
  assert.equal(validateV2Flow, validateV2Plan);
  const dir = mkdtempSync(resolve(tmpdir(), "tap-create-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = resolve(__dirname, "../dist/cli.js");
  const invoke = (...args) => spawnSync(process.execPath, [cli, ...args, "--out", dir], { encoding: "utf8" });
  for (const variant of ["read", "write"]) {
    const ref = "sample/" + variant;
    const result = invoke(ref, "Example", "--variant", variant);
    assert.equal(result.status, 0, result.stderr);
    const flow = JSON.parse(readFileSync(resolve(dir, ref + ".flow.json"), "utf8"));
    assert.deepEqual(flow, buildStarterFlow({ site: "sample", name: variant, description: "Example", variant }));
    assert.equal(validateV2Flow(flow).ok, true);
    assert.doesNotMatch(JSON.stringify(flow), /\$(args|act|observe)/);
    assert.match(readFileSync(resolve(dir, ref + ".README.md"), "utf8"), /tap sample\//);
    assert.equal(invoke(ref).status, 1);
  }
  const notes = resolve(dir, "sample/existing.README.md");
  writeFileSync(notes, "custom notes");
  assert.equal(invoke("sample/existing").status, 1);
  assert.equal(readFileSync(notes, "utf8"), "custom notes");
  assert.equal(invoke("sample/existing", "--force").status, 0);
});
