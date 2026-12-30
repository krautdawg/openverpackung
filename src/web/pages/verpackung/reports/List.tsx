import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import type { Me } from '../../../../shared/auth.ts';
import { REPORT_TYPE } from '../../../../shared/verpackung/common.ts';
import { underTenTonnes, type ReportDto, type ReportsPayload } from '../../../../shared/verpackung/reports.ts';
import { PageHead } from '../../../components/PageHead.tsx';
import { api, ApiError } from '../../../lib/api.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText, useUiLang, type TextKey } from '../../../lang/index.ts';

const TYPE_KEY = {
  HPM1: 'verpackung.reports.type.HPM1',
  HJM1: 'verpackung.reports.type.HJM1',
  HNM1: 'verpackung.reports.type.HNM1',
  HAM1: 'verpackung.reports.type.HAM1',
} as const satisfies Record<string, TextKey>;

const TYPES = REPORT_TYPE;

function longDay(iso: string, lang: 'de' | 'en') {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString(lang === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function ReportList({ me }: { me: Me }) {
  const tx = useText();
  const { lang } = useUiLang();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useTitle(tx('verpackung.reports.title'));
  const canWrite = me.permissions.reports === 'write';
  const reports = useQuery({ queryKey: ['reports'], queryFn: () => api<ReportsPayload>('/reports') });
  const year = new Date().getFullYear();
  const [typeCode, setTypeCode] = useState<(typeof TYPES)[number]>('HJM1');
  const [periodFrom, setPeriodFrom] = useState(`${year}-01-01`);
  const [periodTo, setPeriodTo] = useState(`${year}-12-31`);
  const [systemId, setSystemId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const chosenSystem = systemId || reports.data?.systems[0]?.id || '';
  const latest = reports.data?.reports.find((r) => r.status === 'exported');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const created = await api<ReportDto>('/reports', { method: 'POST', body: { typeCode, periodFrom, periodTo, systemId: chosenSystem } });
      await qc.invalidateQueries({ queryKey: ['reports'] });
      navigate(`/meldungen/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? (err.problem.detail ?? err.problem.title) : tx('verpackung.reports.notFound'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page" aria-busy={reports.isLoading || undefined}>
      <PageHead title={tx('verpackung.reports.title')} intro={tx('verpackung.reports.intro')} />
      {reports.isLoading && <p role="status">{tx('verpackung.reports.loading')}</p>}
      {reports.isError && <div className="alert alert-error" role="alert">{tx('verpackung.reports.notFound')}</div>}
      {reports.data && !latest && <p>{tx('verpackung.reports.empty')}</p>}
      {latest && (
        <div className="alert alert-strong">
          <p>{tx('verpackung.reports.frozen', { label: tx(TYPE_KEY[latest.typeCode]), year: latest.year })}</p>
          <ul>
            <li>{tx('verpackung.reports.sheetItem', { from: longDay(latest.periodFrom, lang), to: longDay(latest.periodTo, lang) })}</li>
            <li>{tx('verpackung.reports.xmlItem', { type: latest.typeCode })}</li>
          </ul>
          <p><Link to={`/meldungen/${latest.id}`}>{tx('verpackung.reports.open')}</Link></p>
        </div>
      )}
      <p lang="en">{tx('verpackung.reports.uploadYourself')}</p>
      <p className="meta">{tx('verpackung.reports.notFiled')} {tx('verpackung.reports.notLicence')}</p>
      <p className="meta">{tx('verpackung.reports.mayNote')}</p>
      {reports.data && underTenTonnes(reports.data.previousYearMassMg) && (
        <p className="meta">{tx('verpackung.reports.underTen', { due: (latest?.year ?? year) + 1 })}</p>
      )}
      <p><Link to="/mengen">{tx('verpackung.reports.toLedger')}</Link></p>

      {canWrite && (
        <form className="form section" onSubmit={submit}>
          <div className="field">
            <label htmlFor="report-type">{tx('verpackung.reports.type')}</label>
            <select id="report-type" className="input select" value={typeCode} onChange={(e) => setTypeCode(e.target.value as (typeof TYPES)[number])}>
              {TYPES.map((code) => <option key={code} value={code}>{code} {tx(TYPE_KEY[code])}</option>)}
            </select>
          </div>
          <p className={typeCode === 'HNM1' ? 'alert alert-warn' : 'meta'}>
            {typeCode === 'HNM1' ? tx('verpackung.reports.adds') : tx('verpackung.reports.replaces')}
          </p>
          {typeCode === 'HAM1' && <p className="meta">{tx('verpackung.reports.ham1')}</p>}
          <p className="meta">{tx('verpackung.reports.hmm1')}</p>
          <div className="form-row">
            <div className="field">
              <label htmlFor="report-from">{tx('verpackung.reports.from')}</label>
              <input id="report-from" className="input" type="date" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="report-to">{tx('verpackung.reports.to')}</label>
              <input id="report-to" className="input" type="date" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="report-system">{tx('verpackung.reports.system')}</label>
            <select id="report-system" className="input select" value={chosenSystem} onChange={(e) => setSystemId(e.target.value)} disabled={!reports.data?.systems.length}>
              {reports.data?.systems.map((s) => <option key={s.id} value={s.id}>{s.operatorId}</option>)}
            </select>
          </div>
          {!reports.data?.systems.length && reports.data && <p>{tx('verpackung.reports.noSystem')}</p>}
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy || !chosenSystem}>{tx('verpackung.reports.create')}</button>
        </form>
      )}

      {reports.data && reports.data.reports.length > 0 && (
        <div className="table-wrap section">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{tx('verpackung.reports.type')}</th>
                <th scope="col">{tx('verpackung.reports.period')}</th>
                <th scope="col">{tx('verpackung.reports.operator')}</th>
                <th scope="col">{tx('verpackung.reports.status')}</th>
              </tr>
            </thead>
            <tbody>
              {reports.data.reports.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/meldungen/${r.id}`}>{r.typeCode} {tx(TYPE_KEY[r.typeCode])}</Link></td>
                  <td>{r.periodFrom} – {r.periodTo}</td>
                  <td>{r.operatorId}</td>
                  <td>{r.status === 'exported' ? tx('verpackung.reports.statusExported') : tx('verpackung.reports.statusDraft')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
