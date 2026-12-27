# create-tap-script

> One command. One starter `.flow.json`. Ready to customize.

```bash
npx create-tap-script@latest github/issues "List issues for a repo"
```

Creates:

```
github/
├── issues.flow.json     # Tap v2 Plan starter
└── issues.README.md     # next-steps notes
```

The starter uses a placeholder origin. Edit every navigation and request
URL, the argument, and the result checks for your own API before running it.

## Usage

```bash
npx create-tap-script@latest <site>/<name> ["description"] [options]
```

| Option | Default | Notes |
|---|---|---|
| `--write` | off | Include a write and an independent confirmation |
| `--variant read\|write` | `read` | Equivalent to `--write` |
| `--out DIR` | cwd | Output directory |
| `--force` | off | Overwrite existing files |
| `--help` | — | Show usage |

## What the starter checks

A read flow navigates to the example origin, requests an item in the page
session and checks that the returned ID matches the argument. Its
`post_return` condition verifies the delivered item. Add the content checks
your task requires.

A write flow sends a POST, then reads the item again. Its `post_act`
condition checks both the requested ID and the expected new state. Try it
on a disposable item first. Adjust the state transition to your API.

Both examples use CEL and named observations. Keep the navigation and
page-session requests on the same origin. See the [flow spec](https://taprun.dev/spec/).

## Have an existing script?

Use one of the dedicated adapters instead:

- [`@taprun/from-playwright`](https://www.npmjs.com/package/@taprun/from-playwright) — convert Playwright `.ts/.js`
- [`@taprun/from-puppeteer`](https://www.npmjs.com/package/@taprun/from-puppeteer) — convert Puppeteer `.ts/.js`

(Stagehand is cloud-coupled and is not supported in v2 — see ADR 2026-05-04 §6.2.)

## Part of the Tap ecosystem

[Tap](https://taprun.dev?utm_source=npm&utm_medium=readme&utm_campaign=create-tap-script) is local-first browser automation — compile your scraper once, run it in your own browser forever, and diff the drift when sites change.

- Format spec: [`@taprun/spec`](https://www.npmjs.com/package/@taprun/spec) — TypeScript types + JSON Schema validator for `.flow.json`
- Run locally: [Tap Chrome extension](https://taprun.dev) — credentials never leave your machine
- Source: <https://github.com/LeonTing1010/tap> · npm: <https://www.npmjs.com/~taprun>

## License

MIT.
