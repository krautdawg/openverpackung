/**
 * Server texts: system mails, task and test mails, and the demo sign-in (GET /config). Same shape as core.ts: German
 * source, English with exactly the same keys. Problem texts are in problems.ts, keyed by their German text.
 * A product adds its own mail, notification and PDF texts here or in its own catalog file merged in lang/index.ts.
 */
const de = {
  'mail.invitation.name': 'Einladung für einen Zugang',
  'mail.password_reset.name': 'Passwort zurücksetzen',
  'mail.invitation.subject': 'Dein Zugang zu {{organisation}}',
  'mail.invitation.body': 'Hallo {{name}},\n\nfür Dich ist ein Zugang zur Verwaltung von {{organisation}} eingerichtet. Leg jetzt Dein Passwort fest; der Link gilt 7 Tage.\n\nPasswort festlegen: {{link}}\n\nViele Grüße\n{{organisation}}',
  'mail.password_reset.subject': 'Neues Passwort für {{organisation}}',
  'mail.password_reset.body': 'Hallo {{name}},\n\njemand hat ein neues Passwort für Deinen Zugang zur Verwaltung von {{organisation}} angefordert. Leg es jetzt fest; der Link gilt 60 Minuten und nur einmal.\n\nNeues Passwort festlegen: {{link}}\n\nWenn Du das nicht warst, ignoriere diese E-Mail; Dein Passwort bleibt dann unverändert.\n\nViele Grüße\n{{organisation}}',
  'mail.open': 'Link öffnen',
  'mail.task.subject': 'Neue Aufgabe: {title}',
  'mail.task.body': 'Hallo {name},\n\n{by} hat Dir eine Aufgabe gegeben: {title}{due}.\n\nAufgaben öffnen: {link}\n\n{organisation}',
  'mail.task.due': ' (bis {date})',
  'mail.test.subject': 'Test von {brand} ({organisation})',
  'mail.test.body': 'Diese E-Mail zeigt: Der Versand aus {brand} funktioniert.',
  'feedback.problem': 'Problem',
  'feedback.idea': 'Idee',
  'feedback.praise': 'Lob',
  'demo.admin.role': 'Admin',
  'demo.admin.hint': 'Darf alles: Einstellungen, Zugänge, Rollen und alle Bereiche.',
  'demo.staff.role': 'Mitarbeit',
  'demo.staff.hint': 'Arbeitet mit den Daten, ohne Einstellungen und Zugänge.',
} as const;

const en: Record<keyof typeof de, string> = {
  'mail.invitation.name': 'Invitation to an account',
  'mail.password_reset.name': 'Password reset',
  'mail.invitation.subject': 'Your account at {{organisation}}',
  'mail.invitation.body': 'Hello {{name}},\n\nan account for the back office of {{organisation}} has been set up for you. Set your password now; the link is valid for 7 days.\n\nSet password: {{link}}\n\nBest wishes\n{{organisation}}',
  'mail.password_reset.subject': 'New password for {{organisation}}',
  'mail.password_reset.body': 'Hello {{name}},\n\nsomeone asked for a new password for your account at {{organisation}}. Set it now; the link is valid for 60 minutes and only once.\n\nSet new password: {{link}}\n\nIf this was not you, ignore this e-mail; your password then stays as it is.\n\nBest wishes\n{{organisation}}',
  'mail.open': 'Open the link',
  'mail.task.subject': 'New task: {title}',
  'mail.task.body': 'Hello {name},\n\n{by} has given you a task: {title}{due}.\n\nOpen tasks: {link}\n\n{organisation}',
  'mail.task.due': ' (by {date})',
  'mail.test.subject': 'Test from {brand} ({organisation})',
  'mail.test.body': 'This e-mail shows that sending from {brand} works.',
  'feedback.problem': 'Problem',
  'feedback.idea': 'Idea',
  'feedback.praise': 'Praise',
  'demo.admin.role': 'Admin',
  'demo.admin.hint': 'May do everything: settings, accounts, roles and every area.',
  'demo.staff.role': 'Staff',
  'demo.staff.hint': 'Works with the data, without settings and accounts.',
};

export const server = { de, en };
