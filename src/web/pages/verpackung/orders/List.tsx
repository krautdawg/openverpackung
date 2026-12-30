import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import type { Me } from '../../../../shared/auth.ts';
import type { OrderDto } from '../../../../shared/verpackung/orders.ts';
import { yearsDiffer } from '../../../../shared/verpackung/orders.ts';
import { Field } from '../../../components/Field.tsx';
import { PageHead } from '../../../components/PageHead.tsx';
import { Sheet } from '../../../components/Sheet.tsx';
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

/** Orders. No customer name, and a German shipment is one row. */
export function OrderList({ me }: { me: Me }) {
  const tx = useText();
  const fmt = useFormat();
  useTitle(tx('verpackung.orders.title'));
  const canWrite = me.permissions.packaging === 'write';
  const [creating, setCreating] = useState(false);
  const list = useQuery({ queryKey: ['orders'], queryFn: () => api<{ items: OrderDto[] }>('/orders') });
  const items = list.data?.items ?? [];
  const imports = [...new Set(items.map((o) => o.importId).filter((id): id is string => !!id))];

  return (
    <div className="page">
      <PageHead
        title={tx('verpackung.orders.title')}
        intro={tx('verpackung.orders.intro')}
        actions={canWrite && (
          <>
            <Link className="btn" to="/einlesen">{tx('verpackung.orders.import')}</Link>
            <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden /> {tx('verpackung.orders.new')}</button>
          </>
        )}
      />
      {canWrite && imports.map((id) => <Undo key={id} id={id} />)}
      <div className="table-wrap">
        {list.data && items.length === 0 ? (
          <div className="empty-state">
            <h2>{tx('verpackung.orders.empty')}</h2>
            <p>{tx('verpackung.orders.emptyHint')}</p>
          </div>
        ) : (
          <table className="table" aria-label={tx('verpackung.orders.title')}>
            <thead>
              <tr>
                <th scope="col">{tx('verpackung.orders.number')}</th>
                <th scope="col">{tx('verpackung.orders.date')}</th>
                <th scope="col">{tx('verpackung.orders.country')}</th>
                <th scope="col">{tx('verpackung.orders.status')}</th>
                <th scope="col">{tx('verpackung.orders.lines')}</th>
                <th scope="col">{tx('verpackung.orders.shipment')}</th>
                <th scope="col">{tx('verpackung.orders.open')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((order) => (
                <tr key={order.id}>
                  <td>{order.externalNumber ?? '–'}</td>
                  <td>{fmt.day(order.orderedOn)}</td>
                  <td>{order.destinationCountry ?? '–'}</td>
                  <td>{order.financialStatus ?? ''}</td>
                  <td>{order.lines.map((line) => `${line.sku ?? '–'} × ${line.quantity}`).join(', ')}</td>
                  <td>{order.counted ? tx('verpackung.orders.counted') : tx('verpackung.orders.notBooked')}</td>
                  <td>{order.openPoints.map((p) => tx(KIND[p.kind] ?? 'verpackung.orders.open')).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {creating && <NewOrder onClose={() => setCreating(false)} />}
    </div>
  );
}

function Undo({ id }: { id: string }) {
  const tx = useText();
  const qc = useQueryClient();
  const [error, setError] = useState<string>();
  async function undo() {
    setError(undefined);
    try {
      await api(`/imports/${id}/undo`, { method: 'POST' });
      await qc.invalidateQueries({ queryKey: ['orders'] });
    } catch (err) {
      const problem = err instanceof ApiError ? err.problem : undefined;
      setError(problem?.detail ?? problem?.title ?? (err instanceof Error ? err.message : ''));
    }
  }
  return (
    <div className="toolbar">
      <button className="btn" onClick={() => void undo()}>{tx('verpackung.orders.undo')}</button>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
    </div>
  );
}

function NewOrder({ onClose }: { onClose: () => void }) {
  const tx = useText();
  const qc = useQueryClient();
  const [error, setError] = useState<ApiError>();
  const [orderedOn, setOrderedOn] = useState('');
  const [shippedOn, setShippedOn] = useState('');
  const ask = yearsDiffer(orderedOn, shippedOn);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => (f.get(k) as string).trim() || null;
    setError(undefined);
    try {
      await api<OrderDto>('/orders', {
        method: 'POST',
        body: {
          externalNumber: text('externalNumber'),
          orderedOn: text('orderedOn'),
          shippedOn: text('shippedOn'),
          destinationCountry: text('destinationCountry'),
          financialStatus: text('financialStatus'),
          lines: [{ sku: text('sku'), quantity: Number(f.get('quantity')), requiresShipping: true }],
        },
      });
      await qc.invalidateQueries({ queryKey: ['orders'] });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err : undefined);
    }
  }
  return (
    <Sheet title={tx('verpackung.orders.new')} open onClose={onClose} footer={<><button type="button" className="btn btn-ghost" onClick={onClose}>{tx('shell.cancel')}</button><button className="btn btn-primary" form="new-order">{tx('verpackung.orders.create')}</button></>}>
      <form id="new-order" className="form" noValidate onSubmit={(e) => void submit(e)}>
        {error && !error.problem.errors && <div className="alert alert-error" role="alert">{error.problem.detail ?? error.problem.title}</div>}
        {ask && <p className="alert alert-warn" role="status">{tx('verpackung.orders.yearQuestion')}</p>}
        <Field label={tx('verpackung.orders.number')} name="externalNumber" />
        <div className="form-row">
          <Field label={tx('verpackung.orders.date')} name="orderedOn" type="date" value={orderedOn} onChange={(e) => setOrderedOn(e.target.value)} />
          <Field label={tx('verpackung.orders.shipped')} name="shippedOn" type="date" value={shippedOn} onChange={(e) => setShippedOn(e.target.value)} />
        </div>
        <div className="form-row">
          <Field label={tx('verpackung.orders.country')} name="destinationCountry" />
          <Field label={tx('verpackung.orders.financial')} name="financialStatus" />
        </div>
        <div className="form-row">
          <Field label={tx('verpackung.orders.sku')} name="sku" />
          <Field label={tx('verpackung.orders.quantity')} name="quantity" type="number" min={1} step={1} required defaultValue={1} />
        </div>
      </form>
    </Sheet>
  );
}
