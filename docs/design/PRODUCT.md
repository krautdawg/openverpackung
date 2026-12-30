# Product, as the screens see it

OpenVerpackung is a year ledger of kilograms. One stored sum per material. The system sheet and the LUCID file are two readings of that sum, not two calculations.

The person using it is a small German seller. They weigh a pack, or they take grams from a shipment. They do not design the page, and they do not file from this app.

## What a screen may say

- The same figures, in both files.
- Add a weighing. Do not overwrite a booked gram.
- After export, those two files stay as they were. A later weighing does not rewrite them.
- The user uploads. The app does not file, licence, or register anyone.
- Hosted price is a slot: "Hosted price not set". Do not print 28.90, 39, 17.79 or 79.

## What a screen may not say

No "Lizenz abschließen". No "wir melden Sie an". No "PPWR-konform", "LUCID-geprüft", or "verkehrsfähig". A registration number is not a seal. The interface never says the seller is done with the law.

## The three working screens

1. Year ledger. One sum per material. System sheet and LUCID file as two columns of the same number. Open rows stay visible and do not count.
2. Weighed pack. Grams, date, source. A new line is added. The old line stays.
3. Frozen report. Export locked. The user uploads. The app does not file.

## States

Each app screen has four hash states: full, empty, loading, error. Forms post nowhere. The line under a form is "Nichts wurde gesendet. Dieses Formular ist noch nicht verbunden." There is no success state.

## Sample, labeled Probe

Glass 10000, 0,630 kg. Paper 20000, 0,360 kg. Plastic 50000, 0,018 kg. Sources are shipments #1001 and #1003, pack GLAS-250, and carton KARTON-S. Open and not counted: cup on #1001 with an empty source, refund #1004, shipping country FR on #1002. Operator id DE0000000000001 is a placeholder. No LUCID number is invented. 2027 has no code 60000, and the cup never becomes 68000. These are not customers.

## System mail

One letter when a year is frozen. It repeats the three sums and says the user uploads. It is not a filing receipt. Nothing in the prototype is sent.
