---
title: "Capture a task with Taprun"
description: "Inspect a URL, review a saved flow and run a working Hacker News example. Learn how to tell whether a flow was saved."
permalink: /capture/
layout: default
---

[Taprun](/) · **Capture** · [Replay](/replay/) · [Verify](/verify/)

# Turn a task into a reusable flow

Decide what you need back before you start. For this example, the task is to get a nonempty list of positive story IDs from the public Hacker News API. It needs no account, browser extension or model.

## Inspect the page

With the [CLI installed](/install), run the following command. If you use Node.js without a global installation, replace `tap` with `npx -y @taprun/cli@latest`.

```sh
tap capture https://hacker-news.firebaseio.com/v0/topstories.json
```

This inspects the source. A successful inspection can return `"flow": null` and `"saved": false`. Supplying a name or intent to a URL survey still leaves the flow unsaved. There is nothing to replay yet.

## Save the example

[Open the example flow](/examples/top-ids.flow.json) and review it. It makes one read request to the URL above, checks the response and returns the IDs. Save the JSON as `top-ids.flow.json` in the folder below. Create the folder if needed. Keep any existing flow with that name.

- Windows users can paste `%USERPROFILE%\.tap\flows\hn` into File Explorer.
- On macOS or Linux, use `~/.tap/flows/hn`.

If you use a custom Tap home, put the file in its `flows/hn` directory. Make sure the file name has no extra `.txt` extension.

## Check and replay

```sh
tap show hn/top-ids
tap verify hn/top-ids
tap run hn/top-ids
```

Check the URL in the saved definition. The read check should report `live`. A successful run should have `state` set to `committed`, `return.outcome` set to `ok`, and positive IDs in `return.data`. The actual list changes throughout the day. [Learn what each check proves](/verify/).

## Review a live recording {#live-recording}

The npm CLI and MCP server share the same live session controls from version 0.30.5. Run `tap capture --help` to see the options. After [connecting Chrome](/install), start with a page you are allowed to inspect. The following example opens the public example domain.

```sh
tap capture https://example.com --live
```

Copy the returned `live_session` value and replace `SESSION_ID` below. These two commands inspect the page and preview recorded operations. An empty recording may have no draft.

```sh
tap capture --session SESSION_ID --digest
tap capture --session SESSION_ID --draft
```

An `--op` or `--ops` call acts on the page immediately. If a batch reports `completed: 1` and `total: 3` with two entries in `results`, the first operation succeeded, the second failed and the third did not run. Inspect the page before continuing. A failed follow-up check can coexist with a completed action. Never retry a write just to check its effect.

When using [Playwright without an extension](/add#noext), keep a single MCP process open for the live session. For example, after a click, wait for the expected route or a visible confirmation and read the updated value. A successful click alone does not tell you what the site saved.

Review the draft and success criteria before saving with `--freeze`. Look for `saved: true` and inspect the saved definition with `tap show site/name`. A saved definition still needs a [result check](/verify/).

## Capture your own task

For a task in Chrome, [connect the browser first](/install). Ask your agent to inspect the page, record a read-only example, review the draft with you and save the flow. Give it a way to reject a plausible but wrong result. For a monthly report, require the account and month to match and test an expired session. Confirm the save with `tap show` before [replaying](/replay/).

Existing scripts can also provide a starting point. See the adapters for [Playwright](/from-playwright/), [Puppeteer](/from-puppeteer/) and [Stagehand](/from-stagehand/), the [starter generator](/create-tap-script/) and the [public format](/spec/plan-v1/).
