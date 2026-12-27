---
title: "Verify a Taprun flow and check its result"
description: "Learn what tap verify checks, how to reject an HTTP 200 challenge page, and how to confirm a write before retrying."
permalink: /verify/
layout: default
---

[Taprun](/) · [Capture](/capture/) · [Replay](/replay/) · **Verify**

# Did the task succeed?

A connection test tells you whether Chrome can talk to Taprun. A read check tells you which steps still work. To decide whether a report is ready to send, also check its account, date range and contents.

## 1. Check the environment

For a Chrome flow, open the intended profile and check the signed-in account. Run `tap embed --verify` to check the executable, native host registration, extension and connection. A passing bridge check says nothing about access to a particular site. See the [setup guide](/install) or [Windows upgrades](/install#windows).

## 2. Find the first failing read

Run `tap verify hn/top-ids` for a saved flow named `hn/top-ids`. This checks the observe steps and their expectations. It skips the action and confirmation phases. The CLI can also report an error before a check starts, for example if the flow does not exist.

{% for verdict in site.data.cli.verdicts %}
- **`{{ verdict.name }}`** — {{ verdict.desc }}
{% endfor %}

If only one field changes, inspect that step and its expectation first. Keep examples that used to work so a fix for one input can be checked against the others.

## 3. Require the right result

In a [local test with four HTTP 200 responses](/#demo), the task was to save the complete text of the requested article. The flow checked the response kind, the article ID, and the text length against the declared character count.

- The requested article contained the words “please verify”. It passed because the content and ID were correct.
- A verification page was classified as `blocked`. A required check prevented the file from being written.
- A different article and a truncated article both looked like normal content. Each failed the required check.

The distinction matters when you automate exports. A read with no required check can finish with a `committed` run and a `blocked` result. A missing check gives you no proof of correctness. Decide what the next step is allowed to consume before you schedule a replay.

## 4. Check a write before retrying

If a write ends in `uncertain`, the destination may already have changed. Inspect the original record using an order number, document ID or another unique reference. If the flow provides a probe, use `tap mark <site>/<name> <key> --probe` to check the original effect. Leave it uncertain while the evidence is inconclusive. Repeating a write can create a duplicate.

## 5. Recheck after a change

Keep a known good result, a wrong result and a blocked response. Replay the read cases with the same inputs after a fix. Check the accepted output and confirm that rejected cases produced no file or follow-up action. Test a write with an isolated test account and an independent way to read back the effect.

Over time, count verified results, failed attempts, manual reviews and time spent repairing the flow. Use the [cost calculator](/#receipts) to estimate whether continuing to automate saves work.
