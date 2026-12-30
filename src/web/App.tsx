import { useQuery } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router';
import { BRAND } from '../shared/brand.ts';
import { Shell } from './components/Shell.tsx';
import { api } from './lib/api.ts';
import { useInstanceConfig, useMe } from './lib/session.tsx';
import './lib/search.ts';
import { AcceptInvite } from './pages/AcceptInvite.tsx';
import { Communication } from './pages/Communication.tsx';
import { Documents } from './pages/Documents.tsx';
import { Login } from './pages/Login.tsx';
import { Overview } from './pages/Overview.tsx';
import { Persons } from './pages/Persons.tsx';
import { ResetPassword } from './pages/ResetPassword.tsx';
import { Setup } from './pages/Setup.tsx';
import { Tasks } from './pages/Tasks.tsx';
import { Unsubscribe } from './pages/Unsubscribe.tsx';
import { ApiTokens } from './pages/settings/ApiTokens.tsx';
import { AuditLog } from './pages/settings/AuditLog.tsx';
import { CustomFieldSettings } from './pages/settings/CustomFieldSettings.tsx';
import { FullExport } from './pages/settings/FullExport.tsx';
import { MailSettings } from './pages/settings/MailSettings.tsx';
import { OrganizationSettings } from './pages/settings/OrganizationSettings.tsx';
import { PrivacySettings } from './pages/settings/PrivacySettings.tsx';
import { Roles } from './pages/settings/Roles.tsx';
import { SecuritySettings } from './pages/settings/SecuritySettings.tsx';
import { SettingsLayout } from './pages/settings/SettingsLayout.tsx';
import { Users } from './pages/settings/Users.tsx';
import { Webhooks } from './pages/settings/Webhooks.tsx';
import { UiLangProvider } from './lang/index.ts';
import { Agents } from './pages/settings/Agents.tsx';
import { DutiesPage } from './pages/verpackung/duties/Duties.tsx';
import { FolderPage } from './pages/verpackung/folder/Folder.tsx';
import { ImportPage } from './pages/verpackung/import/Import.tsx';
import { OpenPointsPage } from './pages/verpackung/ledger/OpenPoints.tsx';
import { QuantitiesPage } from './pages/verpackung/ledger/Quantities.tsx';
import { OrderList } from './pages/verpackung/orders/List.tsx';
import { PackDetail } from './pages/verpackung/packs/Detail.tsx';
import { PackList } from './pages/verpackung/packs/List.tsx';
import { ReportDetail } from './pages/verpackung/reports/Detail.tsx';
import { ReportList } from './pages/verpackung/reports/List.tsx';
import { PackagingSettings } from './pages/verpackung/settings/PackagingSettings.tsx';
import { Connect } from './pages/agents/Connect.tsx';
import { webExtension } from './extensions.ts';

export function App() {
  const me = useMe();
  const cfg = useInstanceConfig();
  // Interface language (decision D15): the account's choice, else the server's answer for this visitor.
  return (
    <UiLangProvider initial={me.data?.uiLanguage ?? cfg.data?.language}>
      <AdminApp />
    </UiLangProvider>
  );
}

function AdminApp() {
  const setup = useQuery({ queryKey: ['setup'], queryFn: () => api<{ needsSetup: boolean }>('/setup') });
  const me = useMe();
  const cfg = useInstanceConfig();

  if (setup.isPending || me.isPending) return null;
  if (setup.isError || me.isError) {
    return (
      <main className="page" role="alert">
        <h1>{BRAND.name} ist gerade nicht erreichbar.</h1>
        <p className="muted" style={{ margin: 'var(--s-3) 0 var(--s-5)' }}>Der Server antwortet nicht. Versuche es gleich noch einmal.</p>
        <button className="btn btn-primary" onClick={() => { void setup.refetch(); void me.refetch(); }}>Erneut versuchen</button>
      </main>
    );
  }
  if (setup.data?.needsSetup) {
    return (
      <Routes>
        <Route path="*" element={<Setup />} />
      </Routes>
    );
  }
  if (!me.data) {
    return (
      <Routes>
        <Route path="/" element={<Navigate to="/anmelden" replace />} />
        <Route path="/anmelden" element={<Login />} />
        <Route path="/einladung" element={<AcceptInvite />} />
        <Route path="/passwort-neu" element={<ResetPassword />} />
        <Route path="/abmelden" element={<Unsubscribe />} />
        <Route path="/verbinden" element={<Connect me={null} />} />
        <Route path="*" element={<Navigate to="/anmelden" replace />} />
      </Routes>
    );
  }
  const user = me.data;
  return (
    <Routes>
      <Route element={<Shell me={me.data} demo={!!cfg.data?.demo || me.data.organization.isDemo} feedback={!!cfg.data?.feedback} />}>
        <Route index element={<Overview me={me.data} />} />
        <Route path="/verbinden" element={<Connect me={me.data} />} />
        <Route path="/aufgaben" element={<Tasks me={me.data} />} />
        {/* One route per list page: opening or closing a sheet must not remount the list (search text, selection). */}
        <Route path="/personen/:id?" element={<Persons me={me.data} />} />
        <Route path="/kommunikation/:id?" element={<Communication me={me.data} />} />
        <Route path="/dokumente/:id?" element={<Documents me={me.data} />} />
        <Route path="/packungen" element={<PackList me={me.data} />} />
        <Route path="/packungen/:id" element={<PackDetail me={me.data} />} />
        <Route path="/auftraege" element={<OrderList me={me.data} />} />
        <Route path="/einlesen" element={<ImportPage me={me.data} />} />
        <Route path="/mengen" element={<QuantitiesPage me={me.data} />} />
        <Route path="/offen" element={<OpenPointsPage me={me.data} />} />
        <Route path="/meldungen" element={<ReportList me={me.data} />} />
        <Route path="/meldungen/:id" element={<ReportDetail me={me.data} />} />
        <Route path="/termine" element={<DutiesPage me={me.data} />} />
        <Route path="/ordner" element={<FolderPage me={me.data} />} />
        {/* A fork's pages (extensions.ts); none upstream. */}
        {webExtension.routes.map((r) => <Route key={r.path} path={r.path} element={<r.component me={user} />} />)}
        <Route path="/einstellungen" element={<SettingsLayout me={me.data} />}>
          <Route index element={<OrganizationSettings me={me.data} />} />
          <Route path="email" element={<MailSettings me={me.data} />} />
          <Route path="datenschutz" element={<PrivacySettings me={me.data} />} />
          <Route path="export" element={<FullExport />} />
          <Route path="webhooks" element={<Webhooks me={me.data} />} />
          <Route path="felder" element={<CustomFieldSettings me={me.data} />} />
          <Route path="sicherheit" element={<SecuritySettings me={me.data} />} />
          <Route path="zugaenge" element={<Users me={me.data} />} />
          <Route path="rollen" element={<Roles me={me.data} />} />
          <Route path="api" element={<ApiTokens me={me.data} />} />
          <Route path="agenten" element={<Agents me={me.data} />} />
          <Route path="protokoll" element={<AuditLog />} />
          <Route path="verpackung" element={<PackagingSettings me={me.data} />} />
        </Route>
        {/* Right after signing in the app is still on /anmelden: go on to the overview. */}
        <Route path="/anmelden" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
