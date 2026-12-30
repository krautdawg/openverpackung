import { CalendarClock, CircleAlert, FolderArchive, FolderOpen, LayoutGrid, ListChecks, type LucideIcon, Mail, Package, Scale, Settings, ShoppingBag, Upload, Users } from 'lucide-react';
import type { OverviewCounts } from '../../shared/auth.ts';
import type { TextKey } from '../lang/index.ts';
import { webExtension } from '../extensions.ts';

export interface NavItem {
  /** Catalog key of the label (shown in the interface language). */
  label: TextKey;
  path: string;
  icon: LucideIcon;
  /** Extra search words for the command palette, German and English (never shown). */
  keywords?: string;
  /** Module the user needs at least read access to; undefined = everyone. */
  module?: string;
  /** Rail section: top (no label), the labelled group, or the rail foot. */
  group: 'top' | 'mengen' | 'main' | 'foot';
  /** Own tab in the phone tab bar; everything else sits behind "Mehr". */
  tab?: boolean;
}

/** Label of the labelled rail group; a product names it after its domain (catalog key nav.group.main). */
export const NAV_GROUPS: Record<'mengen' | 'main', TextKey> = { mengen: 'nav.group.mengen', main: 'nav.group.main' };

/** Main navigation. Each module adds its entry here; the command palette reads the same list. */
export const nav: NavItem[] = [
  { label: 'nav.overview', path: '/', icon: LayoutGrid, keywords: 'start dashboard home now jetzt dran übersicht overview', group: 'top', tab: true },
  { label: 'nav.tasks', path: '/aufgaben', icon: ListChecks, keywords: 'todo tasks due assigned erledigen zuständig frist aufgaben', group: 'top' },
  { label: 'nav.packs', path: '/packungen', icon: Package, keywords: 'packs packungen bestandteile gewicht packaging', module: 'packaging', group: 'mengen' },
  { label: 'nav.orders', path: '/auftraege', icon: ShoppingBag, keywords: 'orders aufträge shop bestellungen', module: 'packaging', group: 'mengen' },
  { label: 'nav.import', path: '/einlesen', icon: Upload, keywords: 'import einlesen csv auftragsliste', module: 'packaging', group: 'mengen' },
  { label: 'nav.quantities', path: '/mengen', icon: Scale, keywords: 'quantities mengen jahrbuch summe kilogramm', module: 'packaging', group: 'mengen' },
  { label: 'nav.openPoints', path: '/offen', icon: CircleAlert, keywords: 'open points offene punkte klären', module: 'packaging', group: 'mengen', tab: true },
  { label: 'nav.reports', path: '/meldungen', icon: FolderArchive, keywords: 'reports meldungen lucid xml bogen', module: 'reports', group: 'mengen' },
  { label: 'nav.duties', path: '/termine', icon: CalendarClock, keywords: 'duties termine fristen', module: 'packaging', group: 'mengen' },
  { label: 'nav.folder', path: '/ordner', icon: FolderOpen, keywords: 'folder nachweis ordner belege', module: 'documents', group: 'mengen' },
  { label: 'nav.persons', path: '/personen', icon: Users, keywords: 'persons contacts addresses list kontakte adressen liste personen', module: 'persons', group: 'main' },
  { label: 'nav.communication', path: '/kommunikation', icon: Mail, keywords: 'e-mail newsletter message mail rundschreiben nachricht kommunikation', module: 'communication', group: 'main' },
  { label: 'nav.documents', path: '/dokumente', icon: FolderOpen, keywords: 'documents files folders upload dateien ordner protokoll formulare dokumente', module: 'documents', group: 'main' },
  { label: 'nav.settings', path: '/einstellungen', icon: Settings, keywords: 'settings organisation accounts roles api audit stammdaten zugänge rollen protokoll einstellungen', group: 'foot' },
  // A fork's entries (extensions.ts); none upstream.
  ...webExtension.nav,
];

/** The entries a user sees: modules with read access. */
export function navFor(permissions: Record<string, string>): NavItem[] {
  return nav.filter((n) => !n.module || (permissions[n.module] ?? 'none') !== 'none');
}

/** Waiting work per rail entry: a plain number at its right edge (0 or unknown shows nothing). */
export function navCount(path: string, c: OverviewCounts | undefined): number {
  if (!c) return 0;
  if (path === '/aufgaben') return c.myTasks;
  if (path === '/offen') return c.openPoints ?? 0;
  return 0;
}
