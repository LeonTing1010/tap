# @taprun/spec

> Public TypeScript types for Tap `.flow.json` files.

```bash
npm install @taprun/spec
```

Use this package to construct flows or inspect their operations in TypeScript.
The examples below track the source tree. Check the [changelog](CHANGELOG.md)
for features still awaiting a package release.

## Public API

- `Flow`, `FlowIntent`, `ArgSpec`, `TapId`. Flows with an `act` phase require a `key`.
- `Op` covers 18 operations. Narrow by `op` to inspect an individual operation.
- `Target` and `TargetResolver` describe selectors and scoped lookups.
- `OP_NAMES_V2`, `OpName`
- `Verdict`, `VERDICT_VALUES` — doctor outcome enum
- `IntentState`, `INTENT_STATES` — write-tap state machine
- `CelExpr`, `Json` — primitive aliases
- `LintError`, `LintRuleName`, `LINT_RULE_NAMES` — consumer-side typing

## Usage

```ts
import type { Flow } from "@taprun/spec";

const flow: Flow = {
  id: { site: "example", name: "list" },
  observe: [{ op: "fetch", url: "https://api.example.com/items", save: "rows" }],
  return: "observe.rows",
};
```

### Scoped targets and network capture

Resolve the dialog before searching for the button inside it. Use
`inViewport` with `topmost` when the button must be on screen and receive
the click.

```ts
import type { Op, Target } from "@taprun/spec";

const button: Target = {
  role: "button", name: "Refresh", within: { role: "dialog" },
  inViewport: true, topmost: true,
};
const operations: Op[] = [
  { op: "extract", from: "network", mode: "arm" },
  { op: "input", kind: "click", target: button },
  { op: "wait", selector: ".results-ready" },
  {
    op: "extract", from: "network", mode: "read", root: "entries[*]",
    per_item: { url: { attr: "url" } }, save: "requests",
  },
  { op: "extract", from: "network", mode: "stop" },
];
```

Network capture requires the Chrome extension. Arm it in the same tab
before the interaction. A read needs both `root` and `per_item`, including
when `mode` is omitted. Verify the expected response before treating a
captured request as evidence that the task succeeded.

## What's NOT in scope

- `forge` (compile URLs / NL into plans)
- `doctor` (semantic cross-validation)
- `heal` (AI-driven plan repair)
- Engine-internal types: `Run`, `IntentRecord`, `Transition`,
  `Fingerprint`, `DoctorOutcome`, `Substrate`, `OpContext`

Those live in the proprietary [Tap CLI](https://taprun.dev). Drift
between this package and the upstream is enforced by an architecture
test in tap-core that runs in CI before every release.

## Versioning

`v0.x` used the legacy plan format. Run `tap migrate scan` to check for
flows that need migration.

`v1.x` is the stable v2 schema. Field additions allowed in `v1.x`
(default-`undefined` preserves older plans). Op-union additions or
field semantic changes require a major bump.

## License

MIT.
