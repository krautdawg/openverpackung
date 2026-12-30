import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import type { Me } from '../../../../shared/auth.ts';
import { formatGrams, materialCodesForYear, milligramsFromGrams, yearOf, type PackComponent, type PackDetail } from '../../../../shared/verpackung/packs.ts';
import { PageHead } from '../../../components/PageHead.tsx';
import { api, ApiError } from '../../../lib/api.ts';
import { useFormat } from '../../../lib/format.ts';
import { todayLocal } from '../../../lib/hooks.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText, useUiLang, type TextKey } from '../../../lang/index.ts';

const CODE_KEY: Record<string, TextKey> = {
  '10000': 'verpackung.packs.code.10000',
  '20000': 'verpackung.packs.code.20000',
  '30000': 'verpackung.packs.code.30000',
  '40000': 'verpackung.packs.code.40000',
  '50000': 'verpackung.packs.code.50000',
  '60000': 'verpackung.packs.code.60000',
  '68000': 'verpackung.packs.code.68000',
  '70000': 'verpackung.packs.code.70000',
  '80000': 'verpackung.packs.code.80000',
};

/** One pack. A weighing is a new row. Grams already stored stay on the page. */
export function PackDetail({ me }: { me: Me }) {
  const { id = '' } = useParams();
  const tx = useText();
  const { lang } = useUiLang();
  const fmt = useFormat();
  useTitle(tx('verpackung.packs.detail'));
  const qc = useQueryClient();
  const pack = useQuery({ queryKey: ['pack', id], queryFn: () => api<PackDetail>(`/packs/${id}`), retry: false });
  const [date, setDate] = useState(todayLocal());
  const [error, setError] = useState<string>();
  const [formKey, setFormKey] = useState(0);
  const canWrite = me.permissions.packaging === 'write';
  const decimal = lang === 'en' ? '.' : ',';
  const codes = materialCodesForYear(yearOf(date));
  const openRows = pack.data?.components.filter((row) => row.supersededAt === null && !row.bookable) ?? [];
  useEffect(() => {
    if (window.location.hash !== '#waegung' || !pack.data) return;
    document.getElementById('waegung')?.scrollIntoView({ block: 'start' });
    document.getElementById('component')?.focus();
  }, [pack.data]);

  function grams(row: PackComponent) {
    return row.milligrams === null ? tx('verpackung.packs.noGrams') : formatGrams(row.milligrams, decimal);
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const milligrams = milligramsFromGrams(String(form.get('grams') ?? ''), decimal);
    if (milligrams === undefined) {
      setError(tx('verpackung.packs.gramsInvalid'));
      return;
    }
    setError(undefined);
    try {
      await api<PackComponent>(`/packs/${id}/components`, {
        method: 'POST',
        body: {
          name: form.get('component'),
          milligrams,
          source: form.get('source'),
          materialCode: form.get('materialCode'),
          validFrom: form.get('validFrom'),
        },
      });
      setFormKey((key) => key + 1);
      await qc.invalidateQueries({ queryKey: ['pack', id] });
      await qc.invalidateQueries({ queryKey: ['packs'] });
    } catch (err) {
      setError(err instanceof ApiError ? [err.problem.title, err.problem.detail].filter(Boolean).join(' ') : undefined);
    }
  }

  return (
    <div className="page">
      <PageHead title={tx('verpackung.packs.detail')} intro={tx('verpackung.packs.lead')} actions={<Link to="/packungen">{tx('verpackung.packs.title')}</Link>} />
      <p className="note">{pack.data ? `${pack.data.name}. ${tx('verpackung.packs.intro')}` : tx('verpackung.packs.intro')}</p>
      {pack.isLoading && <p aria-busy="true">{tx('verpackung.packs.loading')}</p>}
      {pack.isError && <div className="alert alert-error" role="alert">{tx('verpackung.packs.missing')}</div>}
      {pack.data && pack.data.components.length === 0 && <p>{tx('verpackung.packs.emptyWeight')}</p>}
      {openRows.map((row) => (
        <div key={row.id} className="alert alert-error" role="alert">
          <p>{row.milligrams === null ? tx('verpackung.packs.openWeight') : tx('verpackung.packs.openRow', { grams: formatGrams(row.milligrams, decimal) })}</p>
        </div>
      ))}
      {pack.data && pack.data.components.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <caption>{tx('verpackung.packs.caption')}</caption>
            <thead>
              <tr>
                <th scope="col">{tx('verpackung.packs.part')}</th>
                <th scope="col" className="num">{tx('verpackung.packs.grams')}</th>
                <th scope="col">{tx('verpackung.packs.date')}</th>
                <th scope="col">{tx('verpackung.packs.source')}</th>
                <th scope="col">{tx('verpackung.packs.material')}</th>
              </tr>
            </thead>
            <tbody>
              {pack.data.components.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}{row.supersededAt ? ` (${tx('verpackung.packs.earlier')})` : ''}</td>
                  <td className="num">{grams(row)}</td>
                  <td><time dateTime={row.validFrom}>{fmt.day(row.validFrom)}</time></td>
                  <td>{tx(row.source === 'supplier_sheet' ? 'verpackung.packs.source.supplier_sheet' : row.source === 'none' ? 'verpackung.packs.source.none' : 'verpackung.packs.source.weighed')}</td>
                  <td>{CODE_KEY[row.materialCode] ? tx(CODE_KEY[row.materialCode]!) : row.materialCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canWrite && pack.data && (
        <form id="waegung" key={formKey} className="inline-form" noValidate onSubmit={(e) => void add(e)} aria-label={tx('verpackung.packs.addWeight')}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="component">{tx('verpackung.packs.part')}</label>
              <input id="component" name="component" className="input" required autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="grams">{tx('verpackung.packs.grams')}</label>
              <input id="grams" name="grams" className="input" inputMode="decimal" required placeholder={decimal === ',' ? '0,000' : '0.000'} autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="valid-from">{tx('verpackung.packs.date')}</label>
              <input id="valid-from" name="validFrom" className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="source">{tx('verpackung.packs.source')}</label>
              <select id="source" name="source" className="select" required defaultValue="weighed">
                <option value="weighed">{tx('verpackung.packs.source.weighed')}</option>
                <option value="supplier_sheet">{tx('verpackung.packs.source.supplier_sheet')}</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="material-code">{tx('verpackung.packs.material')}</label>
              <select id="material-code" name="materialCode" className="select" required disabled={codes.length === 0} key={yearOf(date)} defaultValue={codes[0] ?? ''}>
                {codes.map((code) => <option key={code} value={code}>{tx(CODE_KEY[code]!)}</option>)}
              </select>
              <p className="hint">{codes.length === 0 ? tx('verpackung.packs.noCodeYear') : tx('verpackung.packs.codeYear')}</p>
            </div>
          </div>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <p><button className="btn btn-primary" disabled={codes.length === 0}>{tx('verpackung.packs.addWeight')}</button></p>
          <p className="note">{tx('verpackung.packs.note')}</p>
        </form>
      )}
    </div>
  );
}
