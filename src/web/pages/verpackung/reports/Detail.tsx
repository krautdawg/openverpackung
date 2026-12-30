import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import type { Me } from '../../../../shared/auth.ts';
import { materialLabel, type ReportDto, type ReportsPayload } from '../../../../shared/verpackung/reports.ts';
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

function longDay(iso: string, lang: 'de' | 'en') {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString(lang === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function ReportDetail({ me }: { me: Me }) {
  const tx = useText();
  const { lang } = useUiLang();
  const { id } = useParams();
  const qc = useQueryClient();
  const canWrite = me.permissions.reports === 'write';
  const reports = useQuery({ queryKey: ['reports'], queryFn: () => api<ReportsPayload>('/reports') });
  const report = reports.data?.reports.find((r) => r.id === id);
  const exported = report?.status === 'exported';
  useTitle(exported ? tx('verpackung.reports.lockTitle') : tx('verpackung.reports.detail'));
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    if (!report) return;
    setBusy(true);
    setError(undefined);
    try {
      await api<ReportDto>(`/reports/${report.id}/confirm`, { method: 'POST', body: { effect: report.effect } });
      await qc.invalidateQueries({ queryKey: ['reports'] });
    } catch (err) {
      setError(err instanceof ApiError ? (err.problem.detail ?? err.problem.title) : tx('verpackung.reports.notFound'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page" aria-busy={reports.isLoading || undefined}>
      <PageHead title={exported ? tx('verpackung.reports.lockTitle') : tx('verpackung.reports.detail')} />
      <p><Link to="/meldungen">{tx('verpackung.reports.back')}</Link></p>
      {reports.isLoading && (
        <div aria-busy="true">
          <p role="status">{tx('verpackung.reports.loading')}</p>
          <div className="skeleton" />
        </div>
      )}
      {reports.data && !report && <div className="alert alert-error" role="alert">{tx('verpackung.reports.notFound')}</div>}
      {report && exported && (
        <>
          <div className="alert alert-strong">
            <p>{tx('verpackung.reports.frozen', { label: tx(TYPE_KEY[report.typeCode]), year: report.year })}</p>
            <ul>
              <li>{tx('verpackung.reports.sheetItem', { from: longDay(report.periodFrom, lang), to: longDay(report.periodTo, lang) })}</li>
              <li>{tx('verpackung.reports.xmlItem', { type: report.typeCode })}</li>
            </ul>
            <p lang="en">{tx('verpackung.reports.uploadYourself')}</p>
          </div>
          {report.filesSame && <p>{tx('verpackung.reports.sameKg')}</p>}
          <p>{tx('verpackung.reports.notFiled')}</p>
          <p>{tx('verpackung.reports.notLicence')} {tx('verpackung.reports.mayNote')}</p>
          <p>{tx('verpackung.reports.operator')} {report.operatorId}</p>
          <p>{tx('verpackung.reports.registration')} {report.registrationNumber ?? tx('verpackung.reports.registrationMissing')}</p>
          <p className="meta">{tx('verpackung.reports.registrationHint')}</p>
          <p><a className="btn" href={`/api/v1/reports/${report.id}/sheet`}>{tx('verpackung.reports.viewSheet')}</a></p>
          <p><a className="btn" href={`/api/v1/reports/${report.id}/xml`}>{tx('verpackung.reports.downloadXml')}</a></p>
        </>
      )}
      {report && !exported && (
        <>
          <p>{tx('verpackung.reports.draftLead')}</p>
          <p className={report.effect === 'adds' ? 'alert alert-warn' : 'alert alert-strong'}>
            {report.effect === 'adds' ? tx('verpackung.reports.adds') : tx('verpackung.reports.replaces')}
          </p>
          {report.typeCode === 'HAM1' && <p>{tx('verpackung.reports.ham1')}</p>}
          <p className="meta">{tx('verpackung.reports.confirmHint')}</p>
          <p><button type="button" className="btn" disabled>{tx('verpackung.reports.viewSheet')}</button></p>
          <p className="meta">{tx('verpackung.reports.held')}</p>
        </>
      )}
      {report && <SheetTable report={report} />}
      {report && !exported && canWrite && (
        <div className="form section">
          <label className="check">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> {tx('verpackung.reports.acknowledge')}
          </label>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <button className="btn btn-primary" type="button" disabled={!ack || busy} onClick={() => void confirm()}>{tx('verpackung.reports.confirm')}</button>
        </div>
      )}
      {error && exported && <div className="alert alert-error" role="alert">{error}</div>}
    </div>
  );
}

function SheetTable({ report }: { report: ReportDto }) {
  const tx = useText();
  const { lang } = useUiLang();
  return (
    <section className="section">
      <h2>{tx('verpackung.reports.lines')}</h2>
      <p>{tx('verpackung.reports.sheetLead')}</p>
      <div className="table-wrap">
        <table className="table">
          <caption>{tx('verpackung.reports.sheetCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{tx('verpackung.reports.material')}</th>
              <th scope="col">{tx('verpackung.reports.code')}</th>
              <th scope="col" className="num">{tx('verpackung.reports.mass')}</th>
            </tr>
          </thead>
          <tbody>
            {report.lines.map((line) => (
              <tr key={line.materialCode}>
                <td>{materialLabel(line.materialCode, lang)}</td>
                <td>{line.materialCode}</td>
                <td className="num">{line.massText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
