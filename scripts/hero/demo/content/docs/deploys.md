---
title: "Deploys"
description: "How a change gets to production, and back."
order: 1
---

## Ship a change

Merge to main. The build runs the tests, then replaces one server at a time.

## Roll back

```bash
./deploy --to previous
```

It takes the last good build, so there is nothing to compile.
