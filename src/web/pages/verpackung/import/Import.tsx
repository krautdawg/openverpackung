import { useState } from 'react';
import { Link } from 'react-router';
import type { Me } from '../../../../shared/auth.ts';
import { ORDER_FIELDS, type ImportPreview, type OrderField } from '../../../../shared/verpackung/orders.ts';
import { PageHead } from '../../../components/PageHead.tsx';
import { api, ApiError } from '../../../lib/api.ts';
import { useFormat } from '../../../lib/format.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText, type TextKey } from '../../../lang/index.ts';

const KIND: Record<string, TextKey> = {
  refund: 'verpackung.orders.kind.refund',
  foreign: 'verpackung.orders.kind.foreign',
  missing_weight: 'verpackung.orders.kind.missing_weight',
  year_unclear: 'verpackung.orders.kind.year_unclear',
  second_system: 'verpackung.orders.kind.second_system',
  code: 'verpackung.orders.kind.code',
  mismatch: 'verpackung.orders.kind.mismatch',
  intra_year: 'verpackung.orders.kind.intra_year',
};

const ROW: Record<string, TextKey> = {
  'empty-quantity': 'verpackung.import.row.empty-quantity',
  'bad-quantity': 'verpackung.import.row.bad-quantity',
  'unreadable-date': 'verpackung.import.row.unreadable-date',
  'missing-number': 'verpackung.import.row.missing-number',
  'missing-sku': 'verpackung.import.row.missing-sku',
  'country-conflict': 'verpackung.import.row.country-conflict',
};

/** Import by column name. The preview is the last look before anything is booked. */
export function ImportPage({ me }: { me: Me }) {
  const tx = useText();
  const fmt = useFormat();
  useTitle(tx('verpackung.import.title'));
  const canWrite = me.permissions.packaging === 'write';
  const [preview, setPreview] = useState<ImportPreview>();
  const [file, setFile] = useState<File>();
  const [mapping, setMapping] = useState<Record<string, OrderField | ''>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{ committed: number; skipped: number }>();

  async function send(next: File, map: Record<string, OrderField | ''>) {
    setBusy(true);
    setError(undefined);
    setDone(undefined);
    try {
      const body = await payload(next, map);
      const result = await api<ImportPreview>('/imports', { method: 'POST', body });
      setPreview(result);
    } catch (err) {
      setError(err instanceof ApiError ? err.problem.detail ?? err.problem.title : '');
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!preview) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = await api<{ committed: number; skipped: string[] }>(`/imports/${preview.id}/commit`, { method: 'POST' });
      setDone({ committed: result.committed, skipped: result.skipped.length });
    } catch (err) {
      setError(err instanceof ApiError ? err.problem.detail ?? err.problem.title : '');
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!preview) return;
    setBusy(true);
    setError(undefined);
    try {
      await api(`/imports/${preview.id}/undo`, { method: 'POST' });
      setDone(undefined);
      setPreview(undefined);
    } catch (err) {
      setError(err instanceof ApiError ? err.problem.detail ?? err.problem.title : '');
    } finally {
      setBusy(false);
    }
  }

  const needsMap = !!preview && preview.unmapped.length > 0 && preview.orders.length === 0;

  return (
    <div className="page">
      <PageHead title={tx('verpackung.import.title')} intro={tx('verpackung.import.intro')} actions={<Link className="btn" to="/auftraege">{tx('verpackung.import.orders')}</Link>} />
      <p className="meta">{tx('verpackung.import.notLive')}</p>
      {!canWrite ? <p>{tx('verpackung.import.noWrite')}</p> : (
        <form className="form" onSubmit={(e) => e.preventDefault()}>
          <div className="field">
            <label htmlFor="order-file">{tx('verpackung.import.file')}</label>
            <input id="order-file" className="input" type="file" accept=".csv,.txt,.xlsx,.ods,text/csv" onChange={(e) => {
              const next = e.target.files?.[0];
              if (!next) return;
              setFile(next);
              setMapping({});
              void send(next, {});
            }} />
          </div>
          {error && <p className="alert alert-error" role="alert">{error}</p>}
          {needsMap && file && (
            <fieldset className="form">
              <legend>{tx('verpackung.import.mapping')}</legend>
              <p className="hint">{tx('verpackung.import.mappingHint')}</p>
              {preview.unmapped.map((header) => (
                <label key={header} className="field">
                  <span className="label">{header}</span>
                  <select className="input" value={mapping[header] ?? ''} onChange={(e) => setMapping((m) => ({ ...m, [header]: e.target.value as OrderField | '' }))}>
                    <option value="">{tx('verpackung.import.ignore')}</option>
                    {ORDER_FIELDS.map((field) => <option key={field} value={field}>{tx(`verpackung.import.field.${field}`)}</option>)}
                  </select>
                </label>
              ))}
              <button className="btn" type="button" disabled={busy} onClick={() => void send(file, mapping)}>{tx('verpackung.import.preview')}</button>
            </fieldset>
          )}
          {preview && (
            <section className="section" aria-live="polite">
              <h2>{tx('verpackung.import.preview')}</h2>
              {preview.dropped.length > 0 && <p className="alert alert-warn">{tx('verpackung.import.dropped', { columns: preview.dropped.join(', ') })}</p>}
              {preview.warnings.length > 0 && (
                <div className="alert alert-warn" role="status">
                  <h3>{tx('verpackung.import.warnings')}</h3>
                  <ul>{preview.warnings.map((w) => <li key={w.externalNumber}>{tx('verpackung.import.known', { number: w.externalNumber })}</li>)}</ul>
                </div>
              )}
              {preview.errors.length > 0 && (
                <div className="alert alert-error" role="alert">
                  <h3>{tx('verpackung.import.errors')}</h3>
                  <ul>{preview.errors.map((row) => <li key={`${row.rowNumber}-${row.code}`}>{tx(ROW[row.code] ?? 'verpackung.import.errors', { row: row.rowNumber })}</li>)}</ul>
                </div>
              )}
              <div className="table-wrap">
                <table className="table" aria-label={tx('verpackung.import.preview')}>
                  <thead>
                    <tr>
                      <th scope="col">{tx('verpackung.orders.number')}</th>
                      <th scope="col">{tx('verpackung.orders.date')}</th>
                      <th scope="col">{tx('verpackung.orders.country')}</th>
                      <th scope="col">{tx('verpackung.orders.lines')}</th>
                      <th scope="col">{tx('verpackung.orders.shipment')}</th>
                      <th scope="col">{tx('verpackung.orders.open')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.orders.map((order) => (
                      <tr key={order.externalNumber}>
                        <td>{order.externalNumber}</td>
                        <td>{fmt.day(order.orderedOn)}</td>
                        <td>{order.destinationCountry ?? '–'}</td>
                        <td>{order.lines.map((line) => `${line.sku} × ${line.quantity}`).join(', ')}</td>
                        <td>{order.counted ? tx('verpackung.import.once') : tx('verpackung.orders.notBooked')}</td>
                        <td>{order.openPoints.map((kind) => tx(KIND[kind] ?? 'verpackung.orders.open')).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="toolbar">
                <button className="btn btn-primary" type="button" disabled={busy || preview.orders.every((o) => o.duplicate) && preview.orders.length > 0 && preview.orders.every((o) => o.duplicate)} onClick={() => void commit()} aria-busy={busy}>{tx('verpackung.import.commit')}</button>
                <button className="btn" type="button" disabled={busy} onClick={() => void undo()}>{tx('verpackung.import.undo')}</button>
              </div>
              {done && <p className="alert alert-ok" role="status">{tx('verpackung.import.committed', { count: done.committed })} {done.skipped ? tx('verpackung.import.skipped', { count: done.skipped }) : ''}</p>}
            </section>
          )}
        </form>
      )}
    </div>
  );
}

async function payload(file: File, mapping: Record<string, OrderField | ''>) {
  const chosen = Object.fromEntries(Object.entries(mapping).filter((entry): entry is [string, OrderField] => !!entry[1]));
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.ods')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { fileName: file.name, bytesBase64: btoa(binary), ...(Object.keys(chosen).length ? { mapping: chosen } : {}) };
  }
  return { fileName: file.name, text: await file.text(), ...(Object.keys(chosen).length ? { mapping: chosen } : {}) };
}
