---
title: "The stale cache"
date: 2026-12-12
description: "We cached the answer, then forgot to ask again."
tags: [caching, performance]
---

A price changed at noon. Half of our servers noticed at one.

Each server kept its own copy for an hour, and nothing told them to drop it. Now the key carries the version of the row, so a new price is a new key:

```python
def price_key(product):
    return f"price:{product.id}:{product.version}"
```

Old keys expire by themselves. Nobody has to remember to clear them.
