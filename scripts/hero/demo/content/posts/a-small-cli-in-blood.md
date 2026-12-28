---
title: "A small CLI in Blood"
date: 2026-11-30
description: "Counting errors in a log, without a script to maintain."
tags: [blood, tools]
---

We had a shell script that counted errors in a log. It broke on spaces, so we wrote it again in Blood.

```blood
/// Count the lines that mention an error.
fn count_errors(log: str) -> u64 {
    let total = 0u64
    for line in log.lines() {
        if line.contains("error") { total += 1u64 }
    }
    total
}
```

One binary, and it reads the same log the deploy job writes.
