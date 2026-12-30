# Mitmachen bei OpenVerpackung

Sicherheitslücken bitte **nicht** als Issue melden, sondern wie in [SECURITY.md](SECURITY.md) beschrieben.

## Du nutzt OpenVerpackung

Schreib ein [Issue](https://github.com/krautdawg/openverpackung/issues/new/choose): was nicht klappt, was fehlt. Du musst nichts programmieren können. Die Formulare fragen: „Wie hast Du uns gefunden, und was nutzt Du heute?“ Das Repository ist noch nicht angelegt.

Bitte poste keine echten Namen, Daten oder Zugangsdaten, auch nicht in Screenshots. Kundenzeilen gehören nicht in ein Issue.

## Du willst Code beitragen

Voraussetzungen: Node 24 und Docker. Einrichtung und Prüfbefehle stehen im README unter [Lokal starten](README.md#lokal-starten) und [Prüfen](README.md#prüfen), die Regeln im Code in [AGENTS.md](AGENTS.md).

1. Beschreib größere Änderungen zuerst in einem Issue.
2. Ändert sich das Verhalten, leg einen OpenSpec-Change an: `npx @fission-ai/openspec new change <name>`. Reine Doku- und Tippfehlerkorrekturen brauchen keinen.
3. Halte den Pull Request klein und bei einem Thema. `npm run typecheck`, `npm run lint` und `npm test` müssen durchlaufen, bei geänderten Abläufen in der Oberfläche auch `npm run test:e2e`.

## Lizenz

OpenVerpackung steht unter der [AGPL-3.0](LICENSE). Mit Deinem Beitrag stimmst Du zu, dass er unter dieser Lizenz veröffentlicht wird.
