import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { mailHtml } from './html.ts';

const base = 'https://app.example/app';
const html = (text: string, more = {}) => mailHtml({ lang: 'de', subject: 'Neues Passwort für <Eva>', text, base, ...more });
const plainLinks = (h: string) => h.replace(/<a style="color:#[0-9a-f]{6}" /g, '<a ');
const buttons = (h: string) => [...h.matchAll(/<a href="([^"]+)" style="display:inline-block[^>]*>([^<]+)</g)].map((b) => [b[1], b[2]]);

it('frames the plain text: title, escaped paragraphs, link lines into the app as buttons; only the logo loads', () => {
  const h = html(`Hallo <b>Eva</b>,\nLeg es hier fest:\n${base}/a?b=1&c="2"\nDanach geht es weiter.\n\nZu Deinen Fristen: ${base}/f?next=https://x.example\n\nSiehe ${base}.`);
  expect(h).toContain('>Neues Passwort für &lt;Eva&gt;</h1>');
  expect(h).toContain('Hallo &lt;b&gt;Eva&lt;/b&gt;,<br>Leg es hier fest:</p>');
  expect(h).toContain('>Danach geht es weiter.</p>');
  expect(buttons(h)).toEqual([[`${base}/a?b=1&amp;c=&quot;2&quot;`, 'Link öffnen'], [`${base}/f?next=https://x.example`, 'Zu Deinen Fristen']]);
  expect(plainLinks(h)).toContain(`Siehe <a href="${base}">${base}</a>.</p>`);
  expect([...h.matchAll(/src="([^"]+)"/g)].map((x) => x[1])).toEqual([`${base}/logo-mail.png`]);
  expect(h).not.toMatch(/<script|<link|url\(|@import|<b>/);
  expect(buttons(html(base, { lang: 'en' }))).toEqual([[base, 'Open the link']]);
});

it('makes no button of a foreign link, of a link in a sentence or in a letter', () => {
  for (const url of ['https://boese.example/app', 'https://app.example.boese.example/', 'https://app.example@boese.example/']) expect(buttons(html(`Öffnen: ${url}`))).toEqual([]);
  expect(buttons(html(`Öffnen: ${base}/x.`))).toEqual([]);
  expect(plainLinks(html(`Mehr: ${base}/x`, { letter: true }))).toContain(`>Mehr: <a href="${base}/x">${base}/x</a></p>`);
});

it('uses the colours of tokens.css in both themes', () => {
  const css = readFileSync('src/web/styles/tokens.css', 'utf8');
  for (const [hex] of html(base).matchAll(/#[0-9a-f]{6}\b/g)) expect(css).toContain(hex);
});
