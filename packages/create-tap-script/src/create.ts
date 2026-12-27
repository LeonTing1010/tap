/** Pure helpers for the create-tap-script CLI. */
import process from "node:process";

export type Variant = "read" | "write";

export interface ParsedArgs {
  site: string;
  name: string;
  description: string;
  variant: Variant;
  outDir: string;
  force: boolean;
  help: boolean;
}

export interface StarterOptions {
  site: string;
  name: string;
  description: string;
  variant: Variant;
}

/**
 * Parse argv into a ParsedArgs. Throws Error with a human-readable
 * message on user-fixable problems (so cli.ts can render usage).
 *
 * Positional form: <site>/<name> "<description>"
 * The description is now a first-class positional (was inferred from URL
 * in v1) — v2 plans do not carry a single target URL; they carry an
 * arbitrary CEL `return` expression and templated op URLs.
 */
export function parseArgs(argv: string[]): ParsedArgs {
  let site = "";
  let name = "";
  let description = "";
  let variant: Variant = "read";
  let outDir = process.cwd();
  let force = false;
  let help = false;

  const positional: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") {
      help = true;
    } else if (a === "--force") {
      force = true;
    } else if (a === "--write") {
      variant = "write";
    } else if (a === "--variant") {
      const v = argv[++i];
      if (v !== "read" && v !== "write") {
        throw new Error(
          `--variant must be "read" or "write" (got "${v}")`,
        );
      }
      variant = v;
    } else if (a === "--out") {
      const v = argv[++i];
      if (!v) throw new Error("--out requires a directory argument");
      outDir = v;
    } else if (a.startsWith("--")) {
      throw new Error(`unknown option: ${a}`);
    } else {
      positional.push(a);
    }
  }

  if (help) {
    return { site, name, description, variant, outDir, force, help };
  }

  if (positional.length < 1) {
    throw new Error(
      `expected at least 1 positional argument (<site>/<name> ["description"]), got ${positional.length}`,
    );
  }

  const id = positional[0];
  if (!/^[a-z0-9][a-z0-9_-]*\/[a-z0-9][a-z0-9_-]*$/.test(id)) {
    throw new Error(
      `invalid identifier "${id}" — must match <site>/<name> with lowercase alnum / dash / underscore`,
    );
  }
  [site, name] = id.split("/");
  description = positional[1] ??
    `Tap flow for ${site}/${name}. Customize the ops and return expression.`;

  return { site, name, description, variant, outDir, force, help };
}

/** Build a starter without loading a browser or calling an endpoint. */
export function buildStarterFlow(opts: StarterOptions) {
  const { site, name, description, variant } = opts;
  const base = `https://api.${site}.example.com/`;
  const nav = { op: "nav", url: base };
  const get = {
    op: "fetch",
    url: base + "items/{{args.someArg}}",
    method: "GET",
    credentials: "page-session",
    format: "json",
    save: "item",
    expect: "has(result.id) && result.id == args.someArg",
  };
  const common = {
    id: { site, name },
    description,
    args: {
      someArg: { type: "string", required: true, description: "ID of the requested item" },
    },
    requires: { runtime: "extension" },
    observe: [nav, get],
  };
  if (variant === "read") {
    return {
      ...common,
      return: '{"outcome": dyn("ok"), "reason": dyn(""), "data": dyn(observe.item)}',
      must: [{
        moment: "post_return",
        holds: 'result.outcome == "ok" && result.data.id == args.someArg',
      }],
    };
  }
  return {
    ...common,
    act: [nav, {
      op: "fetch",
      url: get.url,
      method: "POST",
      credentials: "page-session",
      format: "json",
      body: { id: "{{args.someArg}}", state: "updated" },
      save: "response",
    }],
    key: '"update:" + args.someArg',
    dedup_ttl_seconds: 86400,
    confirm: [nav, get],
    must: [{
      moment: "post_act",
      holds: 'confirm.item.id == args.someArg && confirm.item.state == "updated"',
    }],
    return: "confirm.item",
  };
}

const V2_OPS = new Set([
  "fetch", "nav", "wait", "input", "extract", "cookies", "tap",
  "if", "foreach", "parallel",
  "eval",
]);

const FORBIDDEN_FIELDS = [
  "@context", "type", "motivation", "body", "generator",
  "intent", "legacy", "allowUnverifiable",
];

const FORBIDDEN_OPS = new Set(["exec", "pipe", "parseXML", "screenshot", "scroll"]);

export interface ValidationResult {
  ok: boolean;
  failures: string[];
}

export function validateV2Flow(flow: unknown): ValidationResult {
  const failures: string[] = [];
  if (!flow || typeof flow !== "object" || Array.isArray(flow)) {
    return { ok: false, failures: ["flow must be a non-array object"] };
  }
  const p = flow as Record<string, unknown>;
  for (const f of FORBIDDEN_FIELDS) {
    if (f in p) {
      failures.push(`forbidden v1 field present: ${f}`);
    }
  }
  if (
    !p.id ||
    typeof p.id !== "object" ||
    typeof (p.id as Record<string, unknown>).site !== "string" ||
    typeof (p.id as Record<string, unknown>).name !== "string"
  ) {
    failures.push("flow.id must be { site: string, name: string }");
  }
  if (typeof p.return !== "string") {
    failures.push("flow.return must be a CEL expression string");
  }
  // Discriminated union check: act presence implies key presence.
  if ("act" in p) {
    if (!Array.isArray(p.act)) failures.push("flow.act must be an Op[]");
    if (typeof p.key !== "string") {
      failures.push("write variant: flow.key (CEL string) is required when act is present");
    }
  } else {
    if ("key" in p) {
      failures.push("read variant: flow.key must not be present without act");
    }
  }
  // Check top-level operations in each phase.
  const ops: unknown[] = [];
  if (Array.isArray(p.observe)) ops.push(...p.observe);
  if (Array.isArray(p.act)) ops.push(...p.act);
  if (Array.isArray(p.confirm)) ops.push(...p.confirm);
  for (const o of ops) {
    if (!o || typeof o !== "object") {
      failures.push("op must be an object");
      continue;
    }
    const op = (o as Record<string, unknown>).op;
    if (typeof op !== "string") {
      failures.push("op.op must be a string");
      continue;
    }
    if (FORBIDDEN_OPS.has(op)) {
      failures.push(`forbidden v1 op present: ${op}`);
    } else if (!V2_OPS.has(op)) {
      failures.push(`unknown op: ${op}`);
    }
  }
  return { ok: failures.length === 0, failures };
}

// Existing programmatic consumers still import the original names.
export { buildStarterFlow as buildStarterPlan, validateV2Flow as validateV2Plan };
