import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { Me } from '../../../../shared/auth.ts';
import { MATERIAL_CODES_FROM_2027, MATERIAL_CODES_UNTIL_2026 } from '../../../../shared/verpackung/common.ts';
import type { YearLedger } from '../../../../shared/verpackung/ledger.ts';
import type { PackSummary } from '../../../../shared/verpackung/packs.ts';
import { PageHead } from '../../../components/PageHead.tsx';
import { api, ApiError } from '../../../lib/api.ts';
import { useInstanceConfig } from '../../../lib/session.tsx';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText, type TextKey, type Tx } from '../../../lang/index.ts';
import './ledger.css';

function materialName(tx: Tx, code: string) {
  const key = `verpackung.ledger.material.${code}` as TextKey;
  const label = tx(key);
  return label === key ? code : label;
}

function grams(milligrams: number) {
  return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(milligrams / 1000)} g`;
}

function sourceOf(tx: Tx, origin: YearLedger['groups'][number]['sums'][number]['origins'][number]) {
  const who = origin.orderNumber
    ? tx('verpackung.ledger.origin.order', { order: origin.orderNumber, count: origin.lineQuantity ?? origin.count ?? 1 })
    : tx('verpackung.ledger.origin.pieces', { count: origin.count ?? 1 });
  const source = tx(`verpackung.ledger.source.${origin.componentSource}` as TextKey);
  return `${who}, ${origin.packName}, ${origin.componentName}, ${source}, ${grams(origin.milligrams)}`;
}

function pointLabel(tx: Tx, point: YearLedger['heldOut'][number]) {
  if (point.kind === 'mismatch') return tx('verpackung.ledger.kind.mismatch', { diff: point.differenceText ?? '' });
  if (point.kind === 'refund') return tx('verpackung.ledger.kind.refund', { order: point.orderNumber ?? '' });
  if (point.kind === 'foreign') return tx('verpackung.ledger.kind.foreign', { country: point.destinationCountry ?? '' });
  return tx(`verpackung.ledger.kind.${point.kind}` as TextKey);
}

export function QuantitiesPage({ me }: { me: Me }) {
  const tx = useText();
  const qc = useQueryClient();
  const config = useInstanceConfig();
  const calendarYear = new Date().getFullYear();
  const [year, setYear] = useState(config.data?.demoYear ?? calendarYear);
  const [yearTouched, setYearTouched] = useState(false);
  useEffect(() => {
    if (yearTouched || config.data?.demoYear == null) return;
    setYear(config.data.demoYear);
  }, [config.data?.demoYear, yearTouched]);
  const [error, setError] = useState<string>();
  useTitle(tx('verpackung.ledger.title'));
  const ledger = useQuery({ queryKey: ['bookings', year], queryFn: () => api<YearLedger>(`/bookings?year=${year}`) });
  const empty = !!ledger.data && ledger.data.groups.every((group) => group.sums.length === 0);
  const packs = useQuery({ queryKey: ['packs'], queryFn: () => api<PackSummary[]>('/packs'), enabled: empty });
  const openPack = packs.data?.find((pack) => pack.openCount > 0) ?? packs.data?.[0];
  const canWrite = me.permissions.packaging === 'write';
  const codes = year >= 2027 ? MATERIAL_CODES_FROM_2027 : MATERIAL_CODES_UNTIL_2026;
  const sums = ledger.data?.groups.reduce((n, group) => n + group.sums.length, 0) ?? 0;

  async function reload() {
    await qc.invalidateQueries({ queryKey: ['bookings'] });
    await qc.invalidateQueries({ queryKey: ['open-points'] });
  }

  async function addPiece(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(undefined);
    try {
      await api('/bookings', { method: 'POST', body: { kind: 'piece', year, systemId: form.get('systemId') || null, packComponentId: form.get('packComponentId'), count: Number(form.get('count')) } });
      e.currentTarget.reset();
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : tx('verpackung.ledger.error'));
    }
  }

  async function saveTyped(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(undefined);
    try {
      await api('/bookings', { method: 'POST', body: { kind: 'typed', year, systemId: form.get('systemId'), materialCode: form.get('materialCode'), massText: String(form.get('massText') ?? '') } });
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : tx('verpackung.ledger.error'));
    }
  }

  return (
    <div className="page">
      <PageHead
        title={tx('verpackung.ledger.yearHead', { year })}
        actions={<><Link className="btn" to="/offen">{tx('verpackung.ledger.toOpen')}</Link><Link className="btn" to="/meldungen">{tx('verpackung.ledger.toReport')}</Link></>}
      />
      <label className="field">
        <span className="label">{tx('verpackung.ledger.year')}</span>
        <input className="input" type="number" min={2019} max={2100} value={year} onChange={(e) => { setYearTouched(true); setYear(Number(e.target.value)); }} />
      </label>
      {config.data?.demoYear === year && year !== calendarYear && <p className="hint">{tx('verpackung.ledger.year.example')}</p>}

      {ledger.isPending && (
        <div aria-busy="true">
          <p>{tx('verpackung.ledger.loading')}</p>
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      )}
      {ledger.isError && (
        <p className="danger-text" role="alert">{tx('verpackung.ledger.error')}</p>
      )}
      {ledger.data && sums === 0 && <p>{tx('verpackung.ledger.empty')}</p>}
      {empty && <p><Link className="btn btn-primary" to={openPack ? `/packungen/${openPack.id}#waegung` : '/packungen'}>{tx('verpackung.ledger.weigh')}</Link></p>}
      {ledger.data && ledger.data.files.blocked && <ul className="warnings"><li>{tx('verpackung.ledger.filesClosed')}</li></ul>}
      {ledger.data && !ledger.data.files.blocked && sums > 0 && <p className="note">{tx('verpackung.ledger.filesOpen')}</p>}
      {ledger.data && ledger.data.heldOut.length > 0 && (
        <ul className="warnings">
          {ledger.data.heldOut.map((point) => <li key={point.id}>{pointLabel(tx, point)}</li>)}
        </ul>
      )}
      {ledger.data?.groups.map((group) => group.sums.length === 0 ? null : (
        <div className="table-wrap" key={group.systemId ?? 'none'}>
          <table className="table">
            <caption>{tx('verpackung.ledger.caption')} {group.operatorId ?? tx('verpackung.ledger.withoutSystem')}</caption>
            <thead>
              <tr>
                <th>{tx('verpackung.ledger.col.material')}</th>
                <th>{tx('verpackung.ledger.col.code')}</th>
                <th className="num">{tx('verpackung.ledger.col.kg')}</th>
                <th className="num ledger-dup">{tx('verpackung.ledger.col.sheet')}</th>
                <th className="num ledger-dup">{tx('verpackung.ledger.col.file')}</th>
              </tr>
            </thead>
            <tbody>
              {group.sums.map((sum) => (
                <tr key={sum.materialCode}>
                  <td>
                    {materialName(tx, sum.materialCode)}
                    <span className="ledger-source">{sum.origins.map((origin) => sourceOf(tx, origin)).join('; ')}</span>
                  </td>
                  <td className="ledger-code">{sum.materialCode}</td>
                  <td className="num">{sum.massText}</td>
                  <td className="num ledger-dup">{sum.sheetText}</td>
                  <td className="num ledger-dup">{sum.fileText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <p className="note">{year >= 2027 ? `${tx('verpackung.ledger.note.no60000', { year })} ` : ''}{tx('verpackung.ledger.note.noIntra')}</p>
      {error && <p className="danger-text" role="alert">{error}</p>}
      {canWrite && ledger.data && (
        <div className="ledger-forms">
          <form className="form" onSubmit={addPiece}>
            <h2>{tx('verpackung.ledger.piece')}</h2>
            <p className="hint">{tx('verpackung.ledger.piece.hint')}</p>
            {ledger.data.components.length === 0 ? <p>{tx('verpackung.ledger.noComponent')}</p> : (
              <>
                <label className="field">{tx('verpackung.ledger.component')}
                  <select className="select" name="packComponentId" required>
                    {ledger.data.components.map((component) => <option key={component.id} value={component.id}>{component.packName} {component.name}</option>)}
                  </select>
                </label>
                <label className="field">{tx('verpackung.ledger.system')}
                  <select className="select" name="systemId">
                    <option value="">{tx('verpackung.ledger.withoutSystem')}</option>
                    {ledger.data.systems.map((system) => <option key={system.id} value={system.id}>{system.operatorId}</option>)}
                  </select>
                </label>
                <label className="field">{tx('verpackung.ledger.count')}
                  <input className="input" name="count" type="number" min={1} required defaultValue={1} />
                </label>
                <button className="btn btn-primary" type="submit">{tx('verpackung.ledger.addPiece')}</button>
              </>
            )}
          </form>
          <form className="form" onSubmit={saveTyped}>
            <h2>{tx('verpackung.ledger.typed')}</h2>
            <p className="hint">{tx('verpackung.ledger.typed.hint')}</p>
            {ledger.data.systems.length === 0 ? <p>{tx('verpackung.ledger.noSystem')}</p> : (
              <>
                <label className="field">{tx('verpackung.ledger.system')}
                  <select className="select" name="systemId" required>
                    {ledger.data.systems.map((system) => <option key={system.id} value={system.id}>{system.operatorId}</option>)}
                  </select>
                </label>
                <label className="field">{tx('verpackung.ledger.material')}
                  <select className="select" name="materialCode" required>
                    {codes.map((code) => <option key={code} value={code}>{code} {materialName(tx, code)}</option>)}
                  </select>
                </label>
                <label className="field">{tx('verpackung.ledger.mass')}
                  <input className="input" name="massText" required pattern="-?\d+,\d{3}" placeholder="0,018" />
                </label>
                <button className="btn btn-primary" type="submit">{tx('verpackung.ledger.saveTyped')}</button>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
