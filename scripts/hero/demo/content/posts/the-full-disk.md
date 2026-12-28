---
title: "Postmortem: the full disk"
date: 2026-11-18
description: "Forty minutes of errors, and the log file behind them."
tags: [incidents]
---

At 02:10 the database stopped accepting writes. A debug log from the last deploy had filled the disk.

## Timeline

- 02:10: writes fail, and the alert fires
- 02:24: the log is found and moved
- 02:50: the queue is empty again

## What changed

Logs now live on their own volume, and we page at 80 percent.
