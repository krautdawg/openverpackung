# OpenVerpackung: quantities on your own server

Connects Claude Code to an OpenVerpackung installation. You name the address. The agent works with the rights of the person who signs in. Confirming an export stays in the browser. The app does not license packaging, register anyone, or make a pack compliant.

The planned repository is [krautdawg/openverpackung](https://github.com/krautdawg/openverpackung). It is not created yet. There is no public demo and no hosted price.

[User guide](../../docs/guide.md) · [Anleitung](../../docs/anleitung.md) · [Agents](../../docs/agents.md)

## What it looks like

```text
claude plugin marketplace add krautdawg/openverpackung
claude plugin install openverpackung@openverpackung
```

Claude Code asks for the address of the installation, without `/mcp`. The browser opens. You sign in and allow the agent. No token is written into a file. Calls appear under Settings → Agents. This path is not proven against a public repository, because that repository does not exist.

## Install in two minutes

Claude Code, once the repository is public:

```sh
claude plugin marketplace add krautdawg/openverpackung
claude plugin install openverpackung@openverpackung
```

Older two-command form, same marketplace:

```sh
/plugin marketplace add krautdawg/openverpackung
/plugin install openverpackung@openverpackung
```

Codex, ChatGPT, Gemini and other MCP clients use the installation's `/mcp` address directly. See [docs/agents.md](../../docs/agents.md). Codex is not a marketplace install in this repository.

## Skills

| Skill | What for |
|---|---|
| openverpackung | How an agent reads packs, orders and sums, and what it must not claim |

## MCP tools

The live list is generated: [docs/tools.md](../../docs/tools.md). Import and confirming an export are not tools.

## How it works

- **Your server.** The plugin sends nothing of its own. Claude Code talks only to the address you name.
- **Your login.** The first call opens the browser. The token stays in the client, not in a file in this repository.
- **No filing.** The agent cannot confirm an export. You upload the XML yourself.
- **No licence.** A registration number in the app is not a seal.
- **Private data.** What the agent reads goes to the model provider. A self-hosted instance has no llms.txt of its own.

## Questions

The app does not register you with LUCID. You upload the file in your own session.

Version 1 does not write the intra-year file. HMM1 is valid in the schema. The refusal names that limit.

There is no public demo. Do not put real customer rows into a shared test account.

The hosted price is not set. This page does not offer one.

## Development

`npm test` and `npm run test:e2e` are in the repository README. Behaviour lives under `openspec/`.

## About

OpenVerpackung is a working name of this repository, not a published product. It is not a dual system and not the packaging register. Licence: [AGPL-3.0-only](../../LICENSE). Imprint and privacy depend on the operator of the installation. They are not in this plugin.
