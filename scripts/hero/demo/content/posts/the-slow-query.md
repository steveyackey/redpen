---
title: "The slow query"
date: 2026-12-20
description: "One missing index, and nine seconds of waiting."
tags: [databases, performance]
---

It took two days to find one slow query.

![A dark circuit board with a chip lit in red](/images/board.jpg)

{{< benchmark name="Order history" before="9.1 s" after="12 ms" >}}

The fix fits in two lines of SQL.

## The index

```sql
create index concurrently orders_recent
  on orders (customer_id, placed_at desc);
```

Check the plan again before you close the ticket.
