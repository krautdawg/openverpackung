import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { Me } from '../../../../shared/auth.ts';
import type { OpenPointDto } from '../../../../shared/verpackung/ledger.ts';
import { PageHead } from '../../../components/PageHead.tsx';
import { api, ApiError } from '../../../lib/api.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText, type TextKey, type Tx } from '../../../lang/index.ts';
import './ledger.css';

function labelOf(tx: Tx, point: OpenPointDto) {
  if (point.kind === 'mismatch') return tx('verpackung.ledger.kind.mismatch', { diff: point.differenceText ?? '' });
  if (point.kind === 'refund') return tx('verpackung.ledger.kind.refund', { order: point.orderNumber ?? '' });
  if (point.kind === 'foreign') return tx('verpackung.ledger.kind.foreign', { country: point.destinationCountry ?? '' });
  return tx(`verpackung.ledger.kind.${point.kind}` as TextKey);
}

function DecideForm({ point, onDone }: { point: OpenPointDto; onDone: () => Promise<void> }) {
  const tx = useText();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const credit = point.bookable && (point.shape === 'line' || point.shape === 'shipment');

  async function decide(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const year = form.get('year');
    const count = form.get('count');
    setError(undefined);
    setPending(true);
    try {
      await api(`/open-points/${point.id}/decide`, {
        method: 'POST',
        body: {
          reason: form.get('reason'),
          outcome: form.get('outcome'),
          ...(year ? { year: Number(year) } : {}),
          ...(count ? { count: Number(count) } : {}),
        },
      });
      await onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : tx('verpackung.ledger.open.error'));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form" onSubmit={decide}>
      <label className="field">{tx('verpackung.ledger.reason')}
        <textarea className="textarea" name="reason" required maxLength={500} />
      </label>
      <label className="field">{tx('verpackung.ledger.outcome')}
        <select className="select" name="outcome" defaultValue="leave-out">
          <option value="leave-out">{tx('verpackung.ledger.outcome.leaveOut')}</option>
          {point.bookable && <option value="book">{tx('verpackung.ledger.outcome.book')}</option>}
          {credit && <option value="credit">{tx('verpackung.ledger.outcome.credit')}</option>}
        </select>
      </label>
      {(point.kind === 'year_unclear' || point.year == null) && (
        <label className="field">{tx('verpackung.ledger.year')}
          <input className="input" name="year" type="number" min={2019} max={2100} />
          <span className="hint">{tx('verpackung.ledger.year.hint')}</span>
        </label>
      )}
      {point.shape === 'none' && point.bookable && (
        <label className="field">{tx('verpackung.ledger.count')}
          <input className="input" name="count" type="number" min={1} />
        </label>
      )}
      {error && <p className="danger-text" role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={pending}>{tx('verpackung.ledger.decide')}</button>
    </form>
  );
}

export function OpenPointsPage({ me }: { me: Me }) {
  const tx = useText();
  const qc = useQueryClient();
  useTitle(tx('verpackung.ledger.open'));
  const points = useQuery({ queryKey: ['open-points'], queryFn: () => api<{ items: OpenPointDto[] }>('/open-points?status=open') });
  const canWrite = me.permissions.packaging === 'write';
  const reload = async () => {
    await qc.invalidateQueries({ queryKey: ['open-points'] });
    await qc.invalidateQueries({ queryKey: ['bookings'] });
  };

  return (
    <div className="page">
      <PageHead title={tx('verpackung.ledger.open')} actions={<Link className="btn" to="/mengen">{tx('verpackung.ledger.toQuantities')}</Link>} />
      {points.isPending && <p aria-busy="true">{tx('verpackung.ledger.open.loading')}</p>}
      {points.isError && <p className="danger-text" role="alert">{tx('verpackung.ledger.open.error')}</p>}
      {points.data && points.data.items.length === 0 && <p>{tx('verpackung.ledger.open.empty')}</p>}
      {points.data?.items.map((point) => (
        <article className="ledger-point" key={point.id}>
          <h2>{labelOf(tx, point)}</h2>
          {point.materialCode && <p className="ledger-code">{point.materialCode}</p>}
          {canWrite && <DecideForm point={point} onDone={reload} />}
        </article>
      ))}
    </div>
  );
}
