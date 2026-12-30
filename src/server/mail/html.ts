import { BRAND } from '../../shared/brand.ts';
import type { UiLang } from '../../shared/lang.ts';
import { escapeHtml, linked } from '../../shared/mail.ts';
import { msg } from '../lang/index.ts';

/** Values of src/web/styles/tokens.css, [light, dark]: mail programs read no custom properties. */
const C = { ground: ['#eeebf1', '#0e0c11'], sheet: ['#f6f4f8', '#151218'], field: ['#282032', '#2c2535'], onField: ['#ede9f2', '#ede9f2'], ink: ['#1e1726', '#edeaf1'], meta: ['#4f4a56', '#ada8b3'], accent: ['#622c91', '#e4cbff'], onAccent: ['#f7f3fc', '#1e1726'] } as const;
const TEXT = "font-family:'Source Sans 3',-apple-system,'Segoe UI',Roboto,Arial,sans-serif;";
const HEAD = "font-family:'Barlow Semi Condensed','Arial Narrow',Arial,sans-serif;font-weight:600;";
const DARK = `.ground{background:${C.ground[1]}!important}.sheet{background:${C.sheet[1]}!important}.field{background:${C.field[1]}!important;color:${C.onField[1]}!important}.ink{color:${C.ink[1]}!important}.meta{color:${C.meta[1]}!important}.link a{color:${C.accent[1]}!important}.button{background:${C.accent[1]}!important}.button a{color:${C.onAccent[1]}!important}`;

/** A line that is only a link, "https://…" or "Label: https://…"; with a full stop after it, it stays text. */
const LINK_LINE = /^((?:[^\n]+: )?https?:\/\/\S*[^\s.,;:!?)>])$/gm;

/**
 * The one frame of every mail: logo and name on the rail colour, subject as title, the text on a white sheet. Made from
 * the plain text, so both parts always say the same. A line that is only a link into the app (`base`, its address with
 * /app) becomes a button with the address below it; a `letter`, written by a person, stays as written. Only the logo loads.
 */
export function mailHtml(m: { lang: UiLang; subject: string; text: string; base: string; letter?: boolean }) {
  const prose = (text: string) => text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p class="ink link" style="margin:0 0 16px;${TEXT}font-size:17px;line-height:26px;color:${C.ink[0]};overflow-wrap:anywhere">${linked(p).replace(/<a /g, `<a style="color:${C.accent[0]}" `)}</p>`).join('\n');
  // The capture group puts the link lines at the odd places.
  const parts = m.letter ? [m.text] : m.text.split(LINK_LINE);
  const html = parts.map((part, i) => {
    const [, label, target = ''] = i % 2 ? /^(?:(.+?): )?(https?:\/\/\S+)$/.exec(part)! : [];
    if (!URL.canParse(target) || new URL(target).origin !== new URL(m.base).origin) return prose(part);
    const url = escapeHtml(target);
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0"><tr><td class="button" style="border-radius:4px;background:${C.accent[0]};mso-padding-alt:12px 24px"><a href="${url}" style="display:inline-block;padding:12px 24px;mso-padding-alt:0;${TEXT}font-size:17px;line-height:22px;font-weight:600;color:${C.onAccent[0]};text-decoration:none">${escapeHtml(label ?? msg(m.lang, 'mail.open'))}</a></td></tr></table>
<p class="meta" style="margin:0 0 24px;${TEXT}font-size:14px;line-height:20px;color:${C.meta[0]};overflow-wrap:anywhere">${url}</p>`;
  });
  return `<!DOCTYPE html>
<html lang="${m.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(m.subject)}</title>
<style>:root{color-scheme:light dark}@media (prefers-color-scheme:dark){${DARK}}</style></head>
<body class="ground" style="margin:0;padding:0;background:${C.ground[0]}">
<table role="presentation" class="ground" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ground[0]}"><tr><td align="center" style="padding:16px 8px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;text-align:left">
<tr><td class="field" style="padding:12px 24px;background:${C.field[0]};${HEAD}font-size:22px;line-height:36px;color:${C.onField[0]}"><img src="${escapeHtml(m.base)}/logo-mail.png" width="36" height="36" alt="" style="border:0;vertical-align:middle;margin-right:12px">${escapeHtml(BRAND.name)}</td></tr>
<tr><td class="sheet" style="padding:32px 24px 16px;background:${C.sheet[0]}">
<h1 class="ink" style="margin:0 0 24px;${HEAD}font-size:28px;line-height:32px;letter-spacing:-0.01em;color:${C.ink[0]};overflow-wrap:anywhere;text-wrap:balance">${escapeHtml(m.subject)}</h1>
${html.join('\n')}
</td></tr></table></td></tr></table>
</body></html>`;
}
