# OpenVerpackung

A weighing slip, not a dual-system checkout. Zinc paper tinted plum. An iron field holds the kilogram. Plum is only the primary control.

## Type

- Display: Antonio 700, self-hosted, `fonts/antonio-latin.woff2`.
- Body: Literata variable, `fonts/literata-latin.woff2`. Dark body weight 350.
- Wordmark only: Besley 500, `fonts/besley-latin.woff2`.
- No third-party font server. German comma decimals. No tracked capitals, no eyebrows, no middle dots, no em dashes.

## Colour

Tokens live in `tokens.css` under the chassis names. The chassis hexes are not shipped.

Light paper `oklch(94.5% 0.008 305)`, ink `oklch(22% 0.03 305)`, accent `oklch(42% 0.16 305)`, field `oklch(26% 0.035 305)`. Dark paper `oklch(16% 0.012 305)`, ink `oklch(94% 0.01 305)`, accent `oklch(52% 0.13 305)`.

Computed contrast, both modes, is at the top of `tokens.css`. Ink on paper is 14.81:1 light and 16.26:1 dark. Accent ink on accent is 8.39:1 light and 5.34:1 dark. Focus on the iron field uses `--color-focus-on-inverse`, 10.75:1 light and 9.99:1 dark. Do not put an accent fill on the iron field.

## Mark

`logo.svg` and `favicon.svg` are an original geometric mark: one bar, two shorter bars. One sum, two readings. Not a scale, not a vendor mark.

## Screens

Landing: the kilogram and its shipments in the iron slip, then the two readings, the open rows, the weighing that stays, the lock, and four limits. German and English both appear. The action is "Jahr anlegen".

App: year ledger, weighed pack, frozen report. Hash states `#voll #leer #laden #fehler`. The theme toggle sets `data-mode` and `data-theme`. The key is `ov-mode`.

## System e-mails

One letter, `email.html`. Subject sense: Jahr 2027 ist eingefroren. First line is the lock. One sentence, then the action "Systembogen ansehen". The banner, the English line, and the address line come after the action, because a letter is not a landing page. The plate repeats the three probe sums. Closing lines: the LUCID file sits beside it, HJM1, Verpackungsart V, and the app did not file it. The prototype says nothing was sent.

Do not add a second mail that claims a filing receipt, a licence, or a registration. A later mail, if one is needed, may only say that a new weighing did not change the frozen files.

## Sheet

`pdf-sheet.html` is one page of the system sheet. Masses with a comma and three decimals. Placeholder operator id. Refusal line: no fee of the office, no licence, no filing. The user uploads in their own session.

## Controls

One filled primary. The theme toggle is quiet. Marketing controls use `--control-h-market`. App controls use `--control-h`, 44px on coarse pointers. Focus is instant. Reduced motion removes transitions.
