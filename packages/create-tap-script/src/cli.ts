#!/usr/bin/env node
/** Write a starter flow and usage notes alongside it. */
import { writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

import {
  buildStarterFlow,
  parseArgs,
  type ParsedArgs,
} from "./create.ts";

async function main(argv: string[]): Promise<number> {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (e) {
    console.error(`error: ${(e as Error).message}`);
    printUsage();
    return 1;
  }

  if (parsed.help) {
    printUsage();
    return 0;
  }

  const { site, name, description, variant, outDir } = parsed;
  const flowPath = join(outDir, site, `${name}.flow.json`);
  const readmePath = join(outDir, site, `${name}.README.md`);

  const existing = [flowPath, readmePath].find(existsSync);
  if (existing && !parsed.force) {
    console.error(
      `error: ${existing} already exists. Pass --force to overwrite.`,
    );
    return 1;
  }

  const flow = buildStarterFlow({ site, name, description, variant });
  await mkdir(dirname(flowPath), { recursive: true });
  await writeFile(flowPath, JSON.stringify(flow, null, 2) + "\n", "utf8");
  await writeFile(
    readmePath,
    buildReadme({ site, name, description, variant }),
    "utf8",
  );

  console.log(`wrote ${flowPath}`);
  console.log(`wrote ${readmePath}`);
  console.log(`Customize the endpoint and verification rules in ${flowPath} before running.`);
  return 0;
}

function printUsage(): void {
  console.error(`Usage: create-tap-script <site>/<name> ["description"] [options]

Arguments:
  <site>/<name>     Tap identifier (e.g. github/issues)
  "description"     Optional human description of what the tap does

Options:
  --write           Scaffold a write flow with confirmation
  --variant <read|write>   Equivalent to --write; "read" (default) or "write"
  --out <DIR>       Output directory (default: cwd)
  --force           Overwrite existing files
  --help            Show this help

Examples:
  create-tap-script github/issues "List issues for a repo"
  create-tap-script gmail/send "Send an email" --write
`);
}

function buildReadme(opts: {
  site: string;
  name: string;
  description: string;
  variant: "read" | "write";
}): string {
  const { site, name, description, variant } = opts;
  const guidance = variant === "read"
    ? "The GET must return the requested ID. Add checks for the content your task needs."
    : "This example sends a POST. Adapt and test it on a disposable item. The confirmation GET must report the requested ID and the new state.";
  return `# ${site}/${name}

${description}

${guidance}

Replace the example origin in every navigation and request. Keep each
page-session request on the origin of its preceding navigation. Edit
the argument, result expression and checks to match your API.

When ready, install the flow under \`~/.tap/flows/${site}/${name}.flow.json\`
and run it with the Tap extension connected.

\`\`\`bash
tap ${site}/${name} someArg=example-id
\`\`\`

## Have an existing Playwright/Puppeteer script?

Use one of the @taprun/from-* adapters to convert it:
- \`@taprun/from-playwright\`
- \`@taprun/from-puppeteer\`

(Stagehand is cloud-coupled and is not supported in v2 — see ADR
2026-05-04 §6.2.)

---

Made with **[Tap](https://taprun.dev?utm_source=scaffold&utm_medium=readme&utm_campaign=create-tap-script)** — browser automation that
runs in *your* browser, not someone else's cloud. Credentials never leave
your machine; compiled plans replay at **zero LLM tokens**.

Doing this every month and would rather not? We set it up and run it for
you on your own machine — **[taprun.dev/done-for-you](https://taprun.dev/done-for-you/?utm_source=scaffold&utm_medium=readme&utm_campaign=create-tap-script)**.
`;
}

// Allow loading as module (for tests) without auto-running main.
const isCli = process.argv[1] && (
  process.argv[1] === fileURLToPath(import.meta.url) ||
  process.argv[1].endsWith("create-tap-script")
);
if (isCli) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}

export { main, buildReadme };
