import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Me } from '../../../../shared/auth.ts';
import { tonnesForReader, tonnesToMg, type DutiesDto } from '../../../../shared/verpackung/duties.ts';
import { PageHead } from '../../../components/PageHead.tsx';
import { Field } from '../../../components/Field.tsx';
import { api, ApiError } from '../../../lib/api.ts';
import { useFormat } from '../../../lib/format.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText, useUiLang } from '../../../lang/index.ts';

/** Deadlines. The page shows dates and thresholds. It does not file and it does not certify. */
export function DutiesPage({ me }: { me: Me }) {
  const tx = useText();
  const { lang } = useUiLang();
  const fmt = useFormat();
  useTitle(tx('verpackung.duties.title'));
  const qc = useQueryClient();
  const duties = useQuery({ queryKey: ['duties'], queryFn: () => api<DutiesDto>('/duties') });
  const canWrite = me.permissions.packaging === 'write';
  const [mass, setMass] = useState('');
  const [massError, setMassError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const data = duties.data;

  async function save(e: FormEvent) {
    e.preventDefault();
    const parsed = tonnesToMg(mass);
    if (Number.isNaN(parsed)) {
      setMassError(tx('verpackung.duties.massError'));
      return;
    }
    setMassError(undefined);
    setSaving(true);
    try {
      qc.setQueryData(['duties'], await api<DutiesDto>('/duties/previous-year', { method: 'PUT', body: { massMg: parsed } }));
      setMass('');
    } catch (err) {
      setMassError(err instanceof ApiError ? (err.problem.detail ?? err.problem.title) : tx('verpackung.duties.error'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <PageHead title={tx('verpackung.duties.title')} intro={tx('verpackung.duties.intro')} />
      {duties.isLoading && <p>{tx('verpackung.duties.loading')}</p>}
      {duties.isError && <p className="error" role="alert">{tx('verpackung.duties.error')}</p>}
      {data && (
        <>
          <section className="section" aria-labelledby="timing">
            <h2 id="timing">{tx('verpackung.duties.timing.heading')}</h2>
            <p>
              {data.timing === 'unclear' && tx('verpackung.duties.timing.unclear')}
              {data.timing === 'year-end' && data.yearEndDue && tx('verpackung.duties.timing.yearEnd', { year: data.previousYear + 1, date: fmt.day(data.yearEndDue) })}
              {data.timing === 'mirror' && tx('verpackung.duties.timing.mirror')}
            </p>
            {data.timing === 'mirror' && (
              data.mirror && data.mirror.reports.length > 0 ? (
                <ul>
                  {data.mirror.reports.map((report) => (
                    <li key={report.id}>{tx('verpackung.duties.mirror.row', { code: report.typeCode, from: fmt.day(report.periodFrom), to: fmt.day(report.periodTo), operator: report.operatorId })}</li>
                  ))}
                </ul>
              ) : <p>{tx('verpackung.duties.mirror.empty')}</p>
            )}
            {canWrite && (
              <form className="form" noValidate onSubmit={(e) => void save(e)}>
                <Field label={tx('verpackung.duties.previous.label')} hint={tx('verpackung.duties.previous.hint')} error={massError} value={mass} onChange={(e) => setMass(e.target.value)} inputMode="decimal" autoComplete="off" />
                <div className="actions-row"><button className="btn btn-primary" disabled={saving}>{tx('verpackung.duties.previous.save')}</button></div>
              </form>
            )}
          </section>
          <section className="section" aria-labelledby="volume">
            <h2 id="volume">{tx('verpackung.duties.volume.title')}</h2>
            <p>{tx('verpackung.duties.volume.rule')}</p>
            <p>{tx('verpackung.duties.volume.named', { date: fmt.day(data.volume.namedDate) })}</p>
            <div className="table-wrap">
              <table className="table" aria-label={tx('verpackung.duties.volume.title')}>
                <tbody>
                  {[data.volume.glass, data.volume.paper, ...data.volume.other].map((row) => (
                    <tr key={row.materialCode}>
                      <td>{row.materialCode === '10000' ? tx('verpackung.duties.volume.glass') : row.materialCode === '20000' ? tx('verpackung.duties.volume.paper') : tx('verpackung.duties.volume.other', { code: row.materialCode })}</td>
                      <td>{tx('verpackung.duties.volume.stored', { tonnes: tonnesForReader(row.tonnesText, lang), kg: row.massText })}</td>
                      <td>{row.reached ? tx('verpackung.duties.volume.reached') : tx('verpackung.duties.volume.under')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>{data.volume.anyReached ? tx('verpackung.duties.volume.any') : tx('verpackung.duties.volume.none')}</p>
          </section>
          <section className="section" aria-labelledby="portal">
            <h2 id="portal">{tx('verpackung.duties.portal.title')}</h2>
            <p>{tx('verpackung.duties.portal.plan', { date: fmt.day(data.portal.initialPlanLastDay) })}</p>
            <p>{tx(data.portal.yearEndPassed ? 'verpackung.duties.portal.yearEnd.passed' : 'verpackung.duties.portal.yearEnd', { date: fmt.day(data.portal.yearEndLastDay) })}</p>
            <p>{data.initialPlan.passed
              ? tx('verpackung.duties.plan.passed', { year: data.initialPlan.year, date: fmt.day(data.initialPlan.acceptedUntil) })
              : tx('verpackung.duties.plan.open', { year: data.initialPlan.year, date: fmt.day(data.initialPlan.acceptedUntil) })}</p>
          </section>
        </>
      )}
    </div>
  );
}
