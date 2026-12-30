import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Me } from '../../../../shared/auth.ts';
import type { FileDto } from '../../../../shared/documents.ts';
import type { FolderDto } from '../../../../shared/verpackung/duties.ts';
import { PageHead } from '../../../components/PageHead.tsx';
import { Field } from '../../../components/Field.tsx';
import { api, ApiError, uploadFile } from '../../../lib/api.ts';
import { useFormat } from '../../../lib/format.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText } from '../../../lang/index.ts';

/** Files on the pack. A signed declaration is brought in. The page does not generate one. */
export function FolderPage({ me }: { me: Me }) {
  const tx = useText();
  const fmt = useFormat();
  useTitle(tx('verpackung.folder.title'));
  const qc = useQueryClient();
  const folder = useQuery({ queryKey: ['pack-folder'], queryFn: () => api<FolderDto>('/folder') });
  const canWrite = me.permissions.documents === 'write';
  const [packId, setPackId] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [reusable, setReusable] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const data = folder.data;

  async function attach(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
    const chosen = packId || data?.packs[0]?.id;
    if (!file || !chosen) return;
    const parsedYear = Number(year);
    if (!Number.isInteger(parsedYear) || parsedYear < 1990 || parsedYear > 2200) {
      setError(tx('verpackung.folder.error'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const uploaded = await uploadFile<FileDto>('/files', file, { name: file.name });
      await api(`/packs/${chosen}/files`, {
        method: 'POST',
        body: { fileId: uploaded.id, year: parsedYear, reusable: reusable === '' ? null : reusable === 'yes' },
      });
      form.reset();
      await qc.invalidateQueries({ queryKey: ['pack-folder'] });
    } catch (err) {
      setError(err instanceof ApiError ? (err.problem.detail ?? err.problem.title) : tx('verpackung.folder.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHead title={tx('verpackung.folder.title')} intro={tx('verpackung.folder.intro')} />
      <p>{tx('verpackung.folder.noDeclaration')}</p>
      <p>{tx('verpackung.folder.bring')}</p>
      <p>{tx('verpackung.folder.notProof')}</p>
      <p className="meta">{tx('verpackung.folder.retentionNote')}</p>
      {folder.isLoading && <p>{tx('verpackung.folder.loading')}</p>}
      {folder.isError && <p className="error" role="alert">{tx('verpackung.folder.error')}</p>}
      {data?.producerRecorded && (
        <section className="section" aria-labelledby="producer-places">
          <h2 id="producer-places">{tx('verpackung.folder.technical')}</h2>
          <p>{tx('verpackung.folder.signed')}</p>
        </section>
      )}
      {data && data.packs.length === 0 && <p>{tx('verpackung.folder.empty')}</p>}
      {data?.packs.map((pack) => (
        <section className="section" key={pack.id} aria-labelledby={`pack-${pack.id}`}>
          <h2 id={`pack-${pack.id}`}>{pack.name}</h2>
          {pack.files.length === 0 ? <p>{tx('verpackung.folder.noFiles')}</p> : (
            <ul>
              {pack.files.map((file) => (
                <li key={file.id}>
                  {file.name}
                  {file.bookingYear ? `, ${file.bookingYear}` : ''}
                  {'. '}
                  {tx('verpackung.folder.retain', { date: fmt.day(file.retainUntil) })}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {canWrite && data && data.packs.length > 0 && (
        <form className="form" noValidate onSubmit={(e) => void attach(e)}>
          <div className="field">
            <label htmlFor="folder-pack">{tx('verpackung.folder.pack')}</label>
            <select id="folder-pack" className="input" value={packId || data.packs[0]?.id} onChange={(e) => setPackId(e.target.value)}>
              {data.packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.name}</option>)}
            </select>
          </div>
          <Field label={tx('verpackung.folder.year')} value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" />
          <div className="field">
            <label htmlFor="folder-reuse">{tx('verpackung.folder.reusable')}</label>
            <select id="folder-reuse" className="input" value={reusable} onChange={(e) => setReusable(e.target.value)}>
              <option value="">{tx('verpackung.folder.reusable.unclear')}</option>
              <option value="yes">{tx('verpackung.folder.reusable.yes')}</option>
              <option value="no">{tx('verpackung.folder.reusable.no')}</option>
            </select>
          </div>
          <Field label={tx('verpackung.folder.file')} name="file" type="file" required />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions-row"><button className="btn btn-primary" disabled={busy}>{tx('verpackung.folder.upload')}</button></div>
        </form>
      )}
    </div>
  );
}
