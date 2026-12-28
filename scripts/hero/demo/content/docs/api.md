---
title: "API"
description: "Endpoints, limits, and errors."
order: 3
---

## List orders

```bash
curl "https://api.example.com/orders?limit=20"
```

## Limits

Each key gets 100 requests a minute. After that, the answer is `429`.
