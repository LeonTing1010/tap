import type {
  ExtractOp, InputOp, Op, ScreenshotOp, Target, TargetResolver,
} from "../src/index.ts";

// Compile real authoring examples through the public entry point.
const card: TargetResolver = { selector: ".card", within: "#results" };
const button: Target = { role: "button", name: "Open", topmost: true, within: card };
const click: InputOp = { op: "input", kind: "click", target: button };
const screenshot: ScreenshotOp = { op: "screenshot", format: "png" };
const fields = { root: "entries[*]", per_item: { url: { attr: "url" } } };
const operations: Op[] = [
  click,
  screenshot,
  { op: "input", kind: "click", target: "#open" },
  { op: "extract", root: "a", per_item: { href: { attr: "href" } } },
  { op: "extract", live: true, root: "article", per_item: { title: { text: "h1" } } },
  { op: "extract", from: "network", mode: "arm" },
  { op: "extract", from: "network", ...fields },
  { op: "extract", from: "network", mode: "read", ...fields, save: "urls" },
  { op: "extract", from: "network", mode: "stop" },
];
declare function accept(op: ExtractOp): void;
operations.forEach((op) => { if (op.op === "extract") accept(op); });

// @ts-expect-error A default network read still needs the field mapping.
accept({ op: "extract", from: "network", root: "entries[*]" });
// @ts-expect-error An explicit read still needs the root.
accept({ op: "extract", from: "network", mode: "read", per_item: {} });
// @ts-expect-error HTML reads retain both required fields.
accept({ op: "extract", from: "args.html" });
// @ts-expect-error Only the network source has a capture lifecycle.
accept({ op: "extract", from: "args.html", mode: "arm", ...fields });
// @ts-expect-error Unknown modes must fail even when read fields are present.
accept({ op: "extract", from: "network", mode: "pause", ...fields });
// @ts-expect-error A nested scope must itself be a valid target.
operations.push({ op: "input", kind: "click", target: { selector: "a", within: 1 } });
// @ts-expect-error The hit-test flag is a boolean.
operations.push({ op: "input", kind: "click", target: { selector: "a", topmost: "yes" } });
