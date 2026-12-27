---
title: "Replay a saved Taprun flow"
description: "Run a local flow with the CLI or MCP, select its output, and recover safely when an operation is uncertain."
permalink: /replay/
layout: default
---

[Taprun](/) · [Capture](/capture/) · **Replay** · [Verify](/verify/)

# Replay a saved task

A saved flow runs its steps locally without asking a model to decide each move again. A new run can return different data as the site, account or inputs change.

## Run a read

Choose a flow you have already reviewed. The example uses the [read-only Hacker News flow](/capture/) saved as `hn/top-ids`. Replace the name with one from your own list.

```sh
tap list
tap show hn/top-ids
tap verify hn/top-ids
tap run hn/top-ids
```

If the flow uses Chrome, [connect the extension](/install) and open the profile with the right account. A public HTTP read may work without a browser. An expired session or a request for verification requires your attention.

For MCP, find saved flows with `resources/list` and inspect the arguments with `resources/read`. Call the `run` tool with the flow's reference and arguments. Saved flows share the same tool.

## Decide what to keep

Use `--out` to save a result locally. Use `--select` to choose a returned field after checking the shape of the result. Require a result check for any data that will be used downstream. For example, [a verification page can have an HTTP 200 response](/#demo).

- **Committed** means the run finished. Check the returned outcome and required checks before using the data.
- **Aborted** means a step or requirement failed. Inspect the first failure before changing the flow.
- **Uncertain** means a write may have taken effect. Check the destination before sending it again.

[Check the result and diagnose a failure →](/verify/)
