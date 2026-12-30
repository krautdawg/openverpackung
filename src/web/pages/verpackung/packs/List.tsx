import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { Me } from '../../../../shared/auth.ts';
import type { PackDetail, PackSummary } from '../../../../shared/verpackung/packs.ts';
import { Field } from '../../../components/Field.tsx';
import { PageHead } from '../../../components/PageHead.tsx';
import { api, ApiError } from '../../../lib/api.ts';
import { todayLocal } from '../../../lib/hooks.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText } from '../../../lang/index.ts';

/** Pack list. An empty list says the row stays open until grams and a source exist. */
export function PackList({ me }: { me: Me }) {
  const tx = useText();
  useTitle(tx('verpackung.packs.title'));
  const qc = useQueryClient();
  const packs = useQuery({ queryKey: ['packs'], queryFn: () => api<PackSummary[]>('/packs') });
  const [error, setError] = useState<string>();
  const [formKey, setFormKey] = useState(0);
  const canWrite = me.permissions.packaging === 'write';

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(undefined);
    try {
      await api<PackDetail>('/packs', {
        method: 'POST',
        body: {
          name: form.get('name'),
          kind: form.get('kind'),
          sku: String(form.get('sku') ?? '').trim() || null,
          validFrom: form.get('validFrom'),
        },
      });
      setFormKey((key) => key + 1);
      await qc.invalidateQueries({ queryKey: ['packs'] });
    } catch (err) {
      setError(err instanceof ApiError ? [err.problem.title, err.problem.detail].filter(Boolean).join(' ') : undefined);
    }
  }

  return (
    <div className="page">
      <PageHead title={tx('verpackung.packs.title')} intro={tx('verpackung.packs.lead')} />
      {canWrite && (
        <form key={formKey} className="inline-form" noValidate onSubmit={(e) => void add(e)} aria-label={tx('verpackung.packs.new')}>
          <div className="form-row">
            <Field label={tx('verpackung.packs.name')} name="name" required autoComplete="off" />
            <div className="field">
              <label htmlFor="pack-kind">{tx('verpackung.packs.kind')}</label>
              <select id="pack-kind" name="kind" className="select" defaultValue="product">
                <option value="product">{tx('verpackung.packs.kind.product')}</option>
                <option value="shipping">{tx('verpackung.packs.kind.shipping')}</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <Field label={tx('verpackung.packs.sku')} name="sku" autoComplete="off" />
            <Field label={tx('verpackung.packs.validFrom')} name="validFrom" type="date" required defaultValue={todayLocal()} />
          </div>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <div className="actions-row" style={{ marginTop: 0 }}><button className="btn btn-primary">{tx('verpackung.packs.new')}</button></div>
        </form>
      )}
      {packs.isLoading && <p aria-busy="true">{tx('verpackung.packs.loading')}</p>}
      {packs.data && packs.data.length === 0 && <p className="empty-state">{tx('verpackung.packs.empty')}</p>}
      {packs.data && packs.data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{tx('verpackung.packs.name')}</th>
                <th scope="col">{tx('verpackung.packs.kind')}</th>
                <th scope="col">{tx('verpackung.packs.sku')}</th>
                <th scope="col">{tx('verpackung.packs.validFrom')}</th>
              </tr>
            </thead>
            <tbody>
              {packs.data.map((pack) => (
                <tr key={pack.id}>
                  <td><Link to={`/packungen/${pack.id}`}>{pack.name}</Link>{pack.openCount > 0 ? ` (${tx('verpackung.packs.open')})` : ''}</td>
                  <td>{tx(pack.kind === 'shipping' ? 'verpackung.packs.kind.shipping' : 'verpackung.packs.kind.product')}</td>
                  <td>{pack.sku ?? ''}</td>
                  <td><time dateTime={pack.validFrom}>{pack.validFrom}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
