/**
 * RaumBuchenView — the public booking page of the Bürgerhaus rooms, drawn from `useRaumBuchenPage()`.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { IconArrowLeft, IconLoader2 } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { tx } from '@/i18n';
import { formatDateTime } from '@/lib/formatters';
import { fieldText, type JourneyRecord } from '@/lib/journey';
import { formatFieldValue } from '@/lib/journey/format';
import { labelOf } from '@/lib/journey/rules';
import { useRaumBuchenPage } from '@/lib/journey/pages/RaumBuchen';
import { Bound } from '@/components/blocks/Bound';
import { FieldErrorSummary } from '@/components/blocks/FieldErrorSummary';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessCard } from '@/components/blocks/SuccessStep';
import { PublicShell } from '@/components/PublicShell';
import { CustomSlot } from '@/components/public/CustomSlot';

export default function RaumBuchenView() {
  const page = useRaumBuchenPage();
  const e = page.entry;
  const thanksRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (page.state === 'sent') thanksRef.current?.focus?.();
  }, [page.state]);

  if (page.state === 'loading') return <PublicShell loading />;
  if (page.state === 'unavailable') {
    return (
      <PublicShell>
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-sm">{tx('Die Seite konnte gerade nicht geladen werden.')}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Erneut versuchen')}</Button>
        </div>
      </PublicShell>
    );
  }
  if (page.state === 'missing-link') {
    return (
      <PublicShell>
        <p className="text-sm" role="alert" data-public-link-invalid="">
          {page.base.linkedId
            ? tx('Dieser Link ist nicht mehr gültig. Bitte den aktuellen Link oder QR-Code verwenden.')
            : tx('Dieser Link ist unvollständig. Bitte öffne den Link, den du bekommen hast.')}
        </p>
      </PublicShell>
    );
  }

  const S = e.spec.subject;
  const titleOf = (r: JourneyRecord): string => (S && S.title ? fieldText(r, S.title) : '') || '—';
  const FIELD_PLACEHOLDER: Record<string, string> = {
    beginn: tx('z. B. Samstag 14:00'),
    ende: tx('z. B. Samstag 18:30'),
    mietdauer_stunden: tx('z. B. 4,5'),
    anlass: tx('z. B. Vereinsfeier, Seminar, Kochkurs'),
    verein: tx('Falls Sie für einen Verein buchen'),
    verein_webseite: 'https://', // i18n-exempt
    email: tx('name@beispiel.de'),
    telefon: tx('Für Rückfragen'),
  };
  const FIELD_LABEL: Record<string, string> = {
    beginn: tx('Beginn'),
    ende: tx('Ende'),
    mietdauer_stunden: tx('Mietdauer in Stunden'),
    anlass: tx('Anlass'),
    vorname: tx('Vorname'),
    nachname: tx('Nachname'),
    verein: tx('Verein'),
    verein_webseite: tx('Webseite des Vereins (optional)'),
    email: tx('E-Mail'),
    telefon: tx('Telefon'),
  };

  /** facts about a room, as the visitor reads them: only what is filled */
  const roomFacts = (r: JourneyRecord): Array<[string, string]> => {
    const rows: Array<[string, string]> = [];
    const add = (key: string) => {
      const t = fieldText(r, key);
      if (t) rows.push([labelOf('raeume', key), formatFieldValue('raeume', key, r.fields[key])]);
    };
    ['groesse_qm', 'bestuhlung', 'ausstattung', 'veranstaltungsarten', 'stundensatz', 'letzte_reinigung'].forEach(add);
    const keeper = [fieldText(r, 'hausmeister_vorname'), fieldText(r, 'hausmeister_nachname')].filter(Boolean).join(' ');
    if (keeper) rows.push([tx('Hausmeister'), keeper]);
    return rows;
  };
  const roomLinks = (r: JourneyRecord): ReactNode => {
    const tel = fieldText(r, 'hausmeister_telefon');
    const mail = fieldText(r, 'hausmeister_email');
    const web = fieldText(r, 'hausverwaltung_webseite');
    if (!tel && !mail && !web) return null;
    const cls = 'inline-flex min-h-11 items-center text-primary underline underline-offset-2';
    return (
      <div className="flex flex-wrap gap-x-4">
        {tel ? <a className={cls} href={`tel:${tel.replace(/\s+/g, '')}`}>{tel}</a> : null}
        {mail ? <a className={cls} href={`mailto:${mail}`}>{mail}</a> : null}
        {web ? <a className={cls} href={web} target="_blank" rel="noreferrer">{tx('Hausverwaltung')}</a> : null}
      </div>
    );
  };
  const roomDetails = (r: JourneyRecord): ReactNode => {
    const rows = roomFacts(r);
    return (
      <div className="flex flex-col gap-2 rounded-2xl bg-muted/50 p-4" data-entry-subject={r.id}>
        <p className="text-lg font-semibold leading-snug">{titleOf(r)}</p>
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex flex-col">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {roomLinks(r)}
      </div>
    );
  };

  const subject = (): ReactNode => {
    if (!S) return null;
    if (!e.needsPick) return e.subject ? roomDetails(e.subject) : null;
    const open = e.tried && !e.subject;
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium" id="raum-label">{tx('Welchen Raum möchten Sie mieten?')}</p>
        <div role="radiogroup" aria-labelledby="raum-label" aria-required="true" aria-invalid={open || undefined}
          className={`grid gap-2 sm:grid-cols-3 ${open ? 'rounded-2xl ring-2 ring-destructive/40 ring-offset-2 ring-offset-background' : ''}`}>
          {e.subjectNote ? <p className="text-sm text-muted-foreground">{e.subjectNote}</p> : null}
          {e.subjects.map(r => {
            const on = e.picked === r.id;
            const busy = e.booking?.taken(r.id) ?? false;
            const qm = fieldText(r, 'groesse_qm');
            return (
              <button key={r.id} type="button" role="radio" aria-checked={on} onClick={() => e.pick(r.id)}
                className={`min-h-11 min-w-11 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${on ? 'border-primary bg-accent' : 'border-border bg-card hover:border-foreground/40'}`}>
                <span className="block font-semibold leading-snug">{titleOf(r)}</span>
                {qm ? <span className="block text-sm text-muted-foreground">{qm} m²</span> : null}
                {busy ? <span className="mt-1 block text-sm font-medium text-destructive">{tx('Im gewählten Zeitraum belegt')}</span> : null}
              </button>
            );
          })}
        </div>
        {open ? <p role="alert" className="text-sm text-destructive">{tx('Bitte wähle zuerst einen Raum aus.')}</p> : null}
        {e.subject ? roomDetails(e.subject) : null}
      </div>
    );
  };

  const fieldGrid = (keys: string[]): ReactNode => (
    <div className="grid gap-3 sm:grid-cols-2" data-entry-fields="">
      {keys.filter(k => e.fields.includes(k)).map(k => {
        const fb = e.fieldBlock(k);
        const drawn = (
          <Bound key={k} form={e.form} name={k} label={FIELD_LABEL[k]} placeholder={FIELD_PLACEHOLDER[k]}
            className={k === 'anlass' ? 'sm:col-span-2' : undefined} rows={4} />
        );
        return fb ? <div key={k} className="sm:col-span-2"><CustomSlot slot={`raum-buchen/${fb.id}`} contract={fb} fallback={drawn} /></div> : drawn;
      })}
    </div>
  );

  // taken periods of the chosen room — never who
  const busyBox = e.booking && e.booking.busy.length > 0 ? (
    <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm" data-entry-busy="" aria-live="polite">
      <p className="font-medium">{tx('An diesem Tag schon belegt')}</p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {e.booking.busy.map(p => (
          <li key={`${p.start}-${p.end}`}>{formatDateTime(p.start) || p.start} – {formatDateTime(p.end ?? p.start) || p.end}</li>
        ))}
      </ul>
    </div>
  ) : null;

  const previewBox = e.previews.some(p => p.value !== null) || e.derived.length > 0 ? (
    <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm" data-entry-preview="" aria-live="polite">
      {e.derived.map(d => (
        <p key={`d-${d.field}`} className="flex flex-wrap justify-between gap-2">
          <span>{labelOf('buchungen', d.field)}</span>
          <span className="font-semibold">{formatFieldValue('buchungen', d.field, d.value ?? 0)}</span>
        </p>
      ))}
      {e.previews.filter(p => p.value !== null).map(p => (
        <p key={p.field} className="flex flex-wrap justify-between gap-2">
          <span>{tx('Voraussichtlich')} · {labelOf('buchungen', p.field)}</span>
          <span className="font-semibold" data-entry-preview-value={p.field}>{formatFieldValue('buchungen', p.field, p.value)}</span>
        </p>
      ))}
    </div>
  ) : null;

  const sendState = e.submit.offline ? (
    <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm">
      {tx('Keine Verbindung — deine Eingaben sind gesichert. Sobald das Netz wieder da ist, senden wir sie automatisch.')}
    </p>
  ) : e.submit.error ? (
    <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{e.submit.error.message}</p>
  ) : null;
  const blockedNote = e.blocked && !(e.needsPick && !e.subject) ? (
    <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive" data-entry-blocked="">{e.blocked}</p>
  ) : null;

  let body: ReactNode;
  if (e.uncertain && page.state !== 'sent') {
    body = (
      <div className="flex flex-col items-start gap-3" role="alert">
        <p className="text-sm">{e.uncertain}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'empty') {
    body = (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">{tx('Gerade gibt es hier keine Räume zur Auswahl. Schau später noch einmal vorbei.')}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'sent') {
    body = (
      <SuccessCard focusRef={thanksRef} tabIndex={-1} className="outline-none" role="status"
        heading={tx('Danke, Ihre Anfrage ist eingegangen.')}
        rows={[...(e.subject ? [{ key: 'subject', label: tx('Raum'), value: titleOf(e.subject) }] : []),
          ...e.sent.map(row => ({ key: row.key, label: row.label, value: row.value }))]}
        rowsProps={{ 'data-entry-sent': '' }}
        actions={(
          <Button type="button" variant="outline" className="min-h-11" onClick={e.another} data-journey-again="">
            {tx('Weitere Buchung anfragen')}
          </Button>
        )} />
    );
  } else {
    const W = e.wizard;
    if (!W) {
      body = (
        <form onSubmit={ev => { void e.send(ev); }} noValidate className="flex flex-col gap-4" data-entry-state="form">
          {subject()}
          <p className="text-base font-medium">{tx('Wann und wofür möchten Sie den Raum mieten?')}</p>
          {e.tried ? <FieldErrorSummary forms={[e.form]} /> : null}
          {fieldGrid(e.fields)}
          {busyBox}
          {previewBox}
          {sendState}
          {blockedNote}
          <Button type="submit" disabled={e.submit.submitting} className="min-h-11 w-full sm:w-auto" data-journey-confirm="">
            {e.submit.submitting ? tx('Wird gesendet …') : tx('Buchung anfragen')}
          </Button>
        </form>
      );
    } else {
      body = (
        <div className="flex flex-col gap-6">
          <IntentWizardShell currentStep={W.step} onStepChange={W.go} forms={[e.form]} draftKey={W.draftKey} back={false} surface="plain"
            answers={e.needsPick && e.subject ? [{ key: 'subject', label: tx('Raum'), value: titleOf(e.subject), step: W.pickStep }] : undefined}>
            {W.steps.map((keys, i) => {
              const n = i + 1;
              const last = n === W.steps.length && !W.review;
              const title = page.stepTitles[i] || tx('Deine Angaben');
              const nextTitle = n === W.steps.length ? tx('Prüfen') : page.stepTitles[i + 1] || undefined;
              return (
                <WizardStep key={`step-${n}`} label={title}>
                  <form
                    onSubmit={ev => {
                      if (last) { void e.send(ev); return; }
                      ev.preventDefault();
                      ev.currentTarget.querySelector<HTMLButtonElement>('[data-journey-next]')?.click();
                    }}
                    noValidate className="flex flex-col gap-4" data-entry-state="form" data-entry-step={n}>
                    {n === W.pickStep ? subject() : null}
                    {n === 1 ? <p className="text-base font-medium">{tx('Wann und wofür möchten Sie den Raum mieten?')}</p> : null}
                    {fieldGrid(keys)}
                    {e.booking && (keys.includes(e.booking.from) || keys.includes(e.booking.to)) ? busyBox : null}
                    {last ? (
                      <>
                        {previewBox}
                        {sendState}
                        {blockedNote}
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                          <Button type="button" variant="ghost" className="min-h-11 gap-1.5" onClick={() => W.go(n - 1)} data-journey-back="">
                            <IconArrowLeft size={16} aria-hidden="true" />{tx('Zurück')}
                          </Button>
                          <Button type="submit" disabled={e.submit.submitting} className="min-h-11 w-full sm:w-auto" data-journey-confirm="">
                            {e.submit.submitting ? <IconLoader2 size={16} stroke={1.5} className="mr-2 animate-spin" aria-hidden="true" /> : null}
                            {e.submit.submitting ? tx('Wird gesendet …') : tx('Buchung anfragen')}
                          </Button>
                        </div>
                      </>
                    ) : (
                      <StepNav onNext={W.check} nextStepLabel={nextTitle} />
                    )}
                  </form>
                </WizardStep>
              );
            })}
            {W.review ? (
              <WizardStep key="review" label={tx('Prüfen')}>
                <div className="flex flex-col gap-4">
                  <SummaryStep
                    forms={[e.form]}
                    submit={e.submit}
                    confirmLabel={tx('Buchung anfragen')}
                    variants={[{ id: 'send', label: tx('Buchung anfragen'), confirm: () => e.send() }]}
                    items={e.subject ? [{ key: 'subject', label: tx('Raum'), value: titleOf(e.subject), ...(e.needsPick ? { step: W.pickStep } : {}) }] : []}
                  >
                    {previewBox}
                  </SummaryStep>
                  {blockedNote}
                </div>
              </WizardStep>
            ) : null}
          </IntentWizardShell>
        </div>
      );
    }
  }

  return (
    <PublicShell title={page.heading} description={tx('Wählen Sie Ihren Raum, prüfen Sie die freien Zeiten und senden Sie Ihre Buchungsanfrage.')}>
      {body}
    </PublicShell>
  );
}
