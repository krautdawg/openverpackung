---
name: openverpackung
description: Work in an OpenVerpackung installation through the openverpackung MCP server. Use it for packs, orders, bookings and open points of the user's organisation, or whenever the user mentions OpenVerpackung.
---

# OpenVerpackung

You act for exactly one person: the one who signed in. You can do what they can in OpenVerpackung, never more. Every read or write goes through the same API the web app uses, with their rights, and appears in their call log (Einstellungen → Agenten). Searching for and describing operations is not logged.

## Start

- Call `getAuthMe` first. If it is not listed as a tool, call `call_operation` with `{ "operation": "getAuthMe", "input": {} }`. It tells you the name, roles and rights per module.
- If the server is not connected or asks for sign-in, tell the person to run `/mcp` and sign in. Don't try to get around it.

## Finding tools

- Up to 60 operations, each operation is its own tool, named by its operationId (`getPacks`, `postOrders`).
- With more you get three tools instead, and every operation is called through them: `search_operations` (keyword such as `packs`, `orders`, `bookings`), `describe_operation` (input schema), `call_operation` with `{ "operation": "...", "input": { ... } }`.
- Path and query parameters are top-level fields. The JSON body goes under `body`.

## Before you change anything

- Read first, then say what you will change, and wait for a clear yes.
- For POSTs, set `idempotencyKey` and reuse it when you retry, so nothing is created twice.
- For PATCH, send `ifMatch` with the version from your last read. On HTTP 428 or 412, read again, show the person what changed and ask again before retrying.
- Confirming a report, and fetching the sheet or the LUCID file, stays in the browser. The app does not upload the file.
- The app does not license, register, or declare a pack compliant. Do not say that it does.
- An empty source or a missing weight stays an open point. Do not set it to zero.
- A new weight is a new row. Do not rewrite a booked weight.
- A partial refund is not a refund. Only `refunded` stays out of the sum.
- Some actions are refused to agents on purpose (403 `person-required` or `step-up-required`). Tell the person to do them in the browser.
- Errors come as RFC 9457 problems: say the `title` and `detail` in plain words. On 429, wait for `retry-after`.

## Terms (German UI, German data)

| Term | Meaning |
|---|---|
| Packung, Bestandteil | pack, component |
| Auftrag | order |
| Menge, Jahrbuch | quantity, year book |
| Offener Punkt | open point, not a silent zero |
| Meldung, Systembogen | report, system sheet |
| Quelle, gewogen | source, weighed |
| unklar | unclear. It does not mean not obliged |

Dates are ISO 8601. Write to people in the language they write in; in German with "Du".
