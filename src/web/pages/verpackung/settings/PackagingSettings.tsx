import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Me } from '../../../../shared/auth.ts';
import { OPERATOR_ID, type PackagingProfile, type PackagingSystem, type PackSummary, type SystemList } from '../../../../shared/verpackung/packs.ts';
import { api, ApiError } from '../../../lib/api.ts';
import { useFormat } from '../../../lib/format.ts';
import { todayLocal } from '../../../lib/hooks.ts';
import { useTitle } from '../../../lib/useTitle.ts';
import { useText } from '../../../lang/index.ts';

const ROLES = ['recorded_yes', 'recorded_no', 'unknown'] as const;

function problemText(err: unknown) {
  return err instanceof ApiError ? [err.problem.title, err.problem.detail].filter(Boolean).join(' ') : undefined;
}

/** Roles, the typed registration number, and systems. A tick here is stored, not a release. */
export function PackagingSettings({ me }: { me: Me }) {
  const tx = useText();
  const fmt = useFormat();
  useTitle(tx('verpackung.settings.title'));
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: ['packaging-profile'], queryFn: () => api<PackagingProfile>('/packaging/profile') });
  const systems = useQuery({ queryKey: ['packaging-systems'], queryFn: () => api<SystemList>('/packaging/systems') });
  const packs = useQuery({ queryKey: ['packs'], queryFn: () => api<PackSummary[]>('/packs') });
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [systemKey, setSystemKey] = useState(0);
  const canWrite = me.permissions.packaging === 'write';
  const shipping = packs.data?.filter((pack) => pack.kind === 'shipping') ?? [];
  const guide = systems.data?.guide;

  function roleOptions() {
    return ROLES.map((role) => (
      <option key={role} value={role}>
        {tx(role === 'recorded_yes' ? 'verpackung.settings.recordedYes' : role === 'recorded_no' ? 'verpackung.settings.recordedNo' : 'verpackung.settings.unknown')}
      </option>
    ));
  }

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(undefined);
    setDone(undefined);
    try {
      await api('/packaging/profile', {
        method: 'PUT',
        body: {
          manufacturerStatus: form.get('manufacturerStatus'),
          producerStatus: form.get('producerStatus'),
          lucidRegistrationNumber: String(form.get('lucidRegistrationNumber') ?? '').trim() || null,
          servicePackOnly: form.get('servicePackOnly') === 'on',
          defaultShippingPackId: String(form.get('defaultShippingPackId') ?? '') || null,
        },
      });
      setDone(tx('verpackung.settings.saved'));
      await qc.invalidateQueries({ queryKey: ['packaging-profile'] });
    } catch (err) {
      setError(problemText(err));
    }
  }

  async function addSystem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const operatorId = String(form.get('operatorId') ?? '').trim();
    setError(undefined);
    setDone(undefined);
    if (!OPERATOR_ID.test(operatorId)) {
      setError(tx('verpackung.settings.operatorInvalid'));
      return;
    }
    try {
      await api<PackagingSystem>('/packaging/systems', {
        method: 'POST',
        body: {
          operatorId,
          registrationNumber: String(form.get('registrationNumber') ?? '').trim() || null,
          validFrom: form.get('validFrom'),
          validTo: String(form.get('validTo') ?? '') || null,
        },
      });
      setSystemKey((key) => key + 1);
      setDone(tx('verpackung.settings.saved'));
      await qc.invalidateQueries({ queryKey: ['packaging-systems'] });
      await qc.invalidateQueries({ queryKey: ['packaging-profile'] });
    } catch (err) {
      setError(problemText(err));
    }
  }

  return (
    <>
      <h2>{tx('verpackung.settings.title')}</h2>
      <p className="note">{tx('verpackung.settings.assumption')}</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {done && <div className="alert alert-ok" role="status">{done}</div>}

      {profile.data && (
        <form key={profile.data.version} className="inline-form" noValidate onSubmit={(e) => void saveProfile(e)} aria-label={tx('verpackung.settings.roles')}>
          <p>{tx('verpackung.settings.roles')}</p>
          <div className="form-row">
            <fieldset>
              <legend>{tx('verpackung.settings.manufacturer')}</legend>
              <select name="manufacturerStatus" className="select" defaultValue={profile.data.manufacturerStatus} disabled={!canWrite} aria-label={tx('verpackung.settings.manufacturer')}>
                {roleOptions()}
              </select>
            </fieldset>
            <fieldset>
              <legend>{tx('verpackung.settings.producer')}</legend>
              <select name="producerStatus" className="select" defaultValue={profile.data.producerStatus} disabled={!canWrite} aria-label={tx('verpackung.settings.producer')}>
                {roleOptions()}
              </select>
            </fieldset>
          </div>
          <p className="hint">{tx('verpackung.settings.unknownNote')}</p>
          <div className="field">
            <label htmlFor="lucid-number">{tx('verpackung.settings.number')}</label>
            <input id="lucid-number" name="lucidRegistrationNumber" className="input" autoComplete="off" defaultValue={profile.data.lucidRegistrationNumber ?? ''} disabled={!canWrite} />
            <p className="hint">{tx('verpackung.settings.numberHint')}</p>
          </div>
          {profile.data.lucidRegistrationNumber && <p className="note">{profile.data.lucidRegistrationNumber}. {tx('verpackung.settings.numberNote')}</p>}
          {profile.data.numbersDisagree && <p className="note">{tx('verpackung.settings.numbersDisagree')}</p>}
          <label>
            <input type="checkbox" name="servicePackOnly" defaultChecked={profile.data.servicePackOnly} disabled={!canWrite} /> {tx('verpackung.settings.servicePack')}
          </label>
          <p className="note">{tx('verpackung.settings.servicePackNote')}</p>
          <div className="field">
            <label htmlFor="default-pack">{tx('verpackung.settings.defaultPack')}</label>
            <select id="default-pack" name="defaultShippingPackId" className="select" defaultValue={profile.data.defaultShippingPackId ?? ''} disabled={!canWrite}>
              <option value="">{tx('verpackung.settings.noDefaultPack')}</option>
              {shipping.map((pack) => <option key={pack.id} value={pack.id}>{pack.name}</option>)}
            </select>
          </div>
          {canWrite && <button className="btn btn-primary">{tx('shell.save')}</button>}
        </form>
      )}

      <section aria-labelledby="systems">
        <h3 id="systems">{tx('verpackung.settings.systems')}</h3>
        {guide && (
          <>
            <p>{tx('verpackung.settings.guide', { version: guide.version, issued: fmt.day(guide.issuedOn), read: fmt.day(guide.readOn) })} <a href={guide.url}>{tx('verpackung.settings.guideLink')}</a></p>
            <div className="table-wrap">
              <table className="table">
                <caption>{guide.title}, {guide.section}</caption>
                <thead>
                  <tr>
                    <th scope="col">{tx('verpackung.settings.guideName')}</th>
                    <th scope="col">{tx('verpackung.settings.operatorId')}</th>
                  </tr>
                </thead>
                <tbody>
                  {guide.rows.map((row) => (
                    <tr key={row.operatorId}>
                      <td>{row.name}</td>
                      <td>{row.operatorId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {systems.data && systems.data.items.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{tx('verpackung.settings.operatorId')}</th>
                  <th scope="col">{tx('verpackung.settings.registration')}</th>
                  <th scope="col">{tx('verpackung.packs.validFrom')}</th>
                  <th scope="col">{tx('verpackung.settings.validTo')}</th>
                </tr>
              </thead>
              <tbody>
                {systems.data.items.map((system) => (
                  <tr key={system.id}>
                    <td>{system.operatorId} <span className="muted">({tx(system.knownFromGuide ? 'verpackung.settings.known' : 'verpackung.settings.notInGuide')})</span></td>
                    <td>{system.registrationNumber ?? ''}</td>
                    <td><time dateTime={system.validFrom}>{fmt.day(system.validFrom)}</time></td>
                    <td>{system.validTo ? <time dateTime={system.validTo}>{fmt.day(system.validTo)}</time> : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {canWrite && (
          <form key={systemKey} className="inline-form" noValidate onSubmit={(e) => void addSystem(e)} aria-label={tx('verpackung.settings.addSystem')}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="operator-id">{tx('verpackung.settings.operatorId')}</label>
                <input id="operator-id" name="operatorId" className="input" required autoComplete="off" spellCheck={false} pattern="[A-Z]{2}[0-9]{13}" list="operator-guide" />
                <p className="hint">{tx('verpackung.settings.operatorHint')}</p>
                <datalist id="operator-guide">
                  {guide?.rows.map((row) => <option key={row.operatorId} value={row.operatorId}>{row.name}</option>)}
                </datalist>
              </div>
              <div className="field">
                <label htmlFor="system-registration">{tx('verpackung.settings.registration')}</label>
                <input id="system-registration" name="registrationNumber" className="input" autoComplete="off" />
                <p className="hint">{tx('verpackung.settings.registrationHint')}</p>
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="system-from">{tx('verpackung.packs.validFrom')}</label>
                <input id="system-from" name="validFrom" className="input" type="date" required defaultValue={todayLocal()} />
              </div>
              <div className="field">
                <label htmlFor="system-to">{tx('verpackung.settings.validTo')}</label>
                <input id="system-to" name="validTo" className="input" type="date" />
              </div>
            </div>
            <button className="btn btn-primary">{tx('verpackung.settings.addSystem')}</button>
          </form>
        )}
      </section>
    </>
  );
}
