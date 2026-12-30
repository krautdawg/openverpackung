# User guide

For a small shipper in Germany who wants to keep packaging quantities and prepare a file. Bold words are the English labels in the interface. The German guide is [anleitung.md](anleitung.md). Install: [operations.md](operations.md).

OpenVerpackung is a working name and is not published. There is no hosted price and no public demo.

The app does not license packaging, does not register anyone, and does not make a pack compliant. It stores no password for a register and calls none. You upload the file yourself.

## 1. Set up

1. Create the organisation. Under **Settings → Security** the line is **Strongly recommended, and easiest with a passkey.** The button is **Add passkey**. Without a second factor: **Until then you confirm important actions with your password.**
2. **Settings → Packaging.** The line is **Two answers, kept apart. The app does not assign a role.**
   - **Manufacturer, extended producer responsibility:** **recorded: yes**, **recorded: no**, or **unclear**.
   - **Producer, PPWR:** the same three values.
   - **Unclear means unclear. It does not mean “not obliged”.**
3. **Registration number** is only the text you type. Beside it: **The number does not prove registration as system participation. The app has filed nothing.**
4. **Record system.** **System operator ID:** two capital letters and thirteen digits from the contract. The field stays empty until you type it. **Registration number on the system** is for comparison only. It is not a field in the LUCID file.
5. **Default shipping pack**, or **none**. **Recorded: only pre-participated service packaging** stores the tick. It is not a release.

## 2. Weigh a pack

1. **Packs**, then **Add a pack**. **Kind** is **Product pack** or **Shipping pack**. The article field is **SKU**.
2. **Add weighing.** Fields: **Part**, **Material code**, **Grams**, **Date**, **Source**.
3. **Source** is **weighed** or **supplier sheet**. **no source** does not count. The note: **An empty source cannot count. A new row does not overwrite the old one.**
4. Otherwise: **Grams with a decimal mark and at most three places, for example 180.000.**
5. The list says **60000 beverage carton, through 2026** and **68000 liquid packaging board, from 2027**. **50000 plastics**. `39000`, `49000` and `79000` are not in the list.

## 3. Import orders

1. **Import.** The introduction: **The list is read by column name, not by column number.**
2. Choose **File**, then **Preview**. **Mapping** is remembered next time. Map an unknown column, or choose **skip**.
3. Names, email, phone and street are dropped before saving. Quantity, **SKU**, country and date stay.
4. **Commit** writes the orders. A counted German shipment counts once. The list says **one shipment** or **not booked**.
5. A known number warns: **Order {number} was imported before. The old booking stays.**
6. **Undo import** works until an issued report contains a booking from this import.
7. If the dates differ: **The order date and the ship date fall in different years. The order is stored and not booked.** The app does not guess the year.
8. **No shop connection. The file stays with you.**

A single order is **Orders**, **Add an order**, **Add**.

## 4. Open points and quantities

1. **Open points.** While a point locks the export, there is no file. Kinds in the list include **Refund undecided**, **Abroad or destination undecided**, **Weight missing**, **Year unclear**, **Code not valid this year**, **Quantity differs**.
2. The list says **Abroad or destination undecided**. The API refuses a booking with: **Ein anderes Zielland bleibt in beiden Dateien draußen.**
3. **Quantities** shows one row per material. Milligrams are added and rounded once, to a thousandth of a kilogram, half away from zero. `12500` mg becomes `0,013`. A zero row is omitted.
4. The sheet and the XML read that stored text. They do not calculate again.

## 5. Reports

1. **Reports.** Without a system: **Enter a system first. Without an operator ID there is no file.**
2. **Create draft.** **Type:** **Plan**, **Year-end**, **Supplement** or **Deduction**. Both days of the period fall in the same calendar year.
3. **HPM1, HJM1 and HAM1 replace an existing report in the open window.** **HNM1 adds to the existing report and may be negative.**
4. **I choose this type explicitly.** Then **Confirm export**. The hint: **The file is created only after this confirmation in the browser. An agent cannot do it.**
5. Then **View system sheet** and **Download LUCID file**. Beside the **System operator ID** is the **Registration number**, or **not entered**. It is not in the XML.
6. **You upload the file in your own session. The app does not file.** Under it: **The app does not upload the file to LUCID or to a system.**
7. **No licence. No registration. No conformity. The app does not certify.**

Version 1 does not write the intra-year file. The text: **Version 1 does not write the intra-year report. The guide and the schema know HMM1. That is not a rejection by the schema.**

## 6. Deadlines and folder

**Deadlines** shows dates from the overview that was read. The introduction: **The app does not report and does not file.**

Save **Last year, tonnes** with **Save last year**. Leave it empty when the mass is unknown. The timing then stays unclear. That is not the path under 10 tonnes.

**Folder:** **Technical documentation**, **Signed declaration**, **Supplier sheet**. Button: **Attach file to the pack**. **The app does not generate a declaration of conformity and does not say that a pack conforms.**

## 7. Take your data with you

**Settings → Full export**, button **Create full export**. The report XML is not in the file store, so it is not mixed into a person export.

## Words and API names

| In the interface | In the API |
|---|---|
| Packs, Add a pack | `GET /packs`, `POST /packs` |
| Add weighing | `POST /packs/:id/components` |
| Import, Preview, Commit | `POST /imports`, `POST /imports/:id/commit` |
| Undo import | `POST /imports/:id/undo` |
| Orders | `GET /orders`, `POST /orders` |
| Quantities | year ledger under `/ledger` |
| Open points | `/open-points` |
| Reports, Create draft | `GET /reports`, `POST /reports` |
| Confirm export | `POST /reports/:id/confirm`, browser only |
| View system sheet | `GET /reports/:id/sheet` |
| Download LUCID file | `GET /reports/:id/xml` |
| Settings → Packaging | `/packaging-profile`, `/packaging-systems` |
| Folder | file on `/packs/:id/files` |

An assistant does not see import or confirm-export. Those paths are in `AGENT_HIDDEN_PATHS`.

## Limits and the exact message

The server sends the German sentence. The English column is the translation key, not a second official text.

| Limit | German message | What you do |
|---|---|---|
| Operator ID is not two capitals and thirteen digits | Die Systembetreiber-ID muss zwei Großbuchstaben und dreizehn Ziffern haben. | Type the ID from the contract. The app invents none. |
| Material code does not match the year | Dieser Materialcode gilt in diesem Jahr nicht. | 60000 through 2026, 68000 from 2027. |
| Intra-year type | Die unterjährige Meldung schreibt Version 1 nicht. | Do not expect that file from the app. |
| Unknown type | Diesen Meldungstyp gibt es nicht. | Choose Plan, Year-end, Supplement or Deduction. |
| Nothing to put in the file | Es gibt keine Menge, die in die Datei gehört. | Close open points. A zero row is not written. |
| Character outside Latin-1, Latin-2 and Latin-3 | Die LUCID-Datei nimmt dieses Zeichen nicht auf. | Shorten or rewrite the name. |
| File on a pack over 20 MiB | No separate sentence in the interface. The limit is `MAX_FILE_BYTES` in `src/shared/documents.ts`. | Attach a smaller file. |
| MCP call over 64 KiB | No separate sentence in the interface. The limit is in `src/server/agents/mcp.ts`. | Shorten the call. |
| Mass without three decimal places | Die Menge braucht drei Nachkommastellen und ein Komma. | Write `0,018`, for example. |
| Booking another destination country | Ein anderes Zielland bleibt in beiden Dateien draußen. | Leave the row visible. Do not pull it into the German file. |
| Undo after an issued report | Die Rücknahme geht nicht. Die Buchung steckt in der ausgegebenen Meldung {report}. | Keep the issued report. |

None of these messages means an authority has accepted the file.

## What the app does not do

It does not license packaging, register anyone, file a report, write a declaration of conformity, or say that a pack is compliant. A service-packaging tick is not a release. A registration number is not a seal.

## Something missing?

Open an [issue](https://github.com/krautdawg/openverpackung/issues/new/choose) once the repository exists. It is not created yet. No real customer names, no credentials. The forms ask: **How did you find us, and what do you use today?**
