/**
 * Buchung telefonisch erfassen — 4-Schritt-Wizard.
 * Steps: 1) Raum auswählen → 2) Beginn, Ende und Mietdauer → 3) Kontaktdaten und Anlass → 4) Prüfen & speichern.
 * Reads: raeume (Auswahl), buchungen (Belegung des Raums, Überschneidungs-Prüfung vor dem Speichern).
 * Writes: buchungen (via useBuchungErfassenFlow; Status „angefragt" / „offen" setzt der Plan).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useEffect, useRef, useState } from 'react';
import { differenceInMinutes, format, parseISO } from 'date-fns';
import { IconCalendarOff } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import {
  fieldLookup,
  fieldNumber,
  occupancyFor,
  periodIsFree,
  useOccupancy,
} from '@/lib/journey';
import { useBuchungErfassenFlow } from '@/lib/journey/flows/BuchungErfassen';
import type { BuchungErfassenFlow } from '@/lib/journey/flows/BuchungErfassen';
import { tx } from '@/i18n';

function showMoment(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return iso.includes('T') ? format(d, 'dd.MM.yyyy HH:mm') : format(d, 'dd.MM.yyyy');
}

export default function BuchungErfassenPage() {
  const [step, setStep] = useState(1);
  const flowRef = useRef<BuchungErfassenFlow | null>(null);

  const flow = useBuchungErfassenFlow({
    steps: {
      raum: 1,
      beginn: 2,
      ende: 2,
      mietdauer_stunden: 2,
      vorname: 3,
      nachname: 3,
      verein: 3,
      verein_webseite: 3,
      email: 3,
      telefon: 3,
      anlass: 3,
    },
    items: {
      raum: r => {
        const art = fieldLookup(r, 'bestuhlung')?.label;
        const qm = fieldNumber(r, 'groesse_qm');
        const satz = fieldNumber(r, 'stundensatz');
        const parts = [
          qm != null ? `${qm} m²` : '',
          art ?? '',
          satz != null ? `${satz} €/h` : '',
        ].filter(Boolean);
        return {
          id: r.id,
          title: fieldLookup(r, 'bezeichnung')?.label ?? tx('Raum'),
          subtitle: parts.join(' · '),
        };
      },
    },
    messages: {
      raum: tx('Bitte einen Raum für diese Buchung wählen.'),
    },
    // Fresh read right before the write: the room must be free in the chosen time.
    check: async ctx => {
      const f = flowRef.current?.forms.buchungen;
      if (!f) return null;
      const raumId = f.get('raum') as string | undefined;
      const von = f.get('beginn') as string | undefined;
      const bis = f.get('ende') as string | undefined;
      if (!raumId || !von || !bis) return null;
      const records = await ctx.port.list('buchungen', { filter: undefined });
      const taken = occupancyFor('buchungen', records, { resource: raumId, times: true });
      return periodIsFree(von, bis, taken) ? null : tx('Der Raum ist in dieser Zeit bereits belegt.');
    },
  });
  flowRef.current = flow;

  const form = flow.forms.buchungen;
  const raumId = (form.get('raum') as string | undefined) ?? null;
  const beginn = (form.get('beginn') as string | undefined) ?? '';
  const ende = (form.get('ende') as string | undefined) ?? '';

  const belegung = useOccupancy(flow.port, 'buchungen', { resource: raumId });
  const taken = raumId ? occupancyFor('buchungen', belegung.records, { resource: raumId, times: true }) : [];
  const conflict = Boolean(raumId && beginn && ende && !periodIsFree(beginn, ende, taken));

  // Mietdauer follows Beginn/Ende as a starting value — never over what the person typed.
  useEffect(() => {
    if (!beginn || !ende) return;
    const a = parseISO(beginn);
    const b = parseISO(ende);
    const minutes = differenceInMinutes(b, a);
    if (Number.isNaN(minutes) || minutes <= 0) return;
    form.prefill('mietdauer_stunden', String(Math.round((minutes / 60) * 100) / 100));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beginn, ende]);

  const pickedRaum = raumId ? flow.picks.raum.labelOf(raumId) : undefined;

  return (
    <IntentWizardShell
      title={tx('Buchung telefonisch erfassen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Lege eine Buchung für einen Mieter an, der nicht online gebucht hat.'),
        needs: [tx('Wunschraum und Zeitraum'), tx('Name, E-Mail und Telefon des Mieters'), tx('Anlass der Buchung')],
      }}
    >
      <WizardStep label={tx('Raum')} description={tx('Welchen Raum möchte der Mieter buchen?')}>
        <EntitySelectStep
          {...flow.picks.raum.select}
          {...flow.pick('raum')}
          searchPlaceholder={tx('Raum suchen …')}
        />
      </WizardStep>

      <WizardStep
        label={tx('Zeitraum')}
        description={tx('Beginn, Ende und Mietdauer eintragen — der Raum darf nicht belegt sein.')}
        needs={['raum']}
      >
        <div className="space-y-4">
          {pickedRaum && (
            <p className="text-sm text-muted-foreground">
              {tx('Gewählter Raum')}: <span className="font-medium text-foreground">{pickedRaum}</span>
            </p>
          )}
          <Bound form={form} name="beginn" />
          <Bound form={form} name="ende" />
          <Bound form={form} name="mietdauer_stunden" hint={tx('In Stunden — wird aus Beginn und Ende vorgeschlagen')} />

          {conflict && (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <IconCalendarOff size={18} className="mt-0.5 shrink-0" />
              <span>{tx('Der Raum ist in dieser Zeit bereits belegt.')}</span>
            </div>
          )}

          {taken.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-border bg-muted/40 p-3">
              <p className="mb-2 text-sm font-medium">{tx('Bereits belegte Zeiten dieses Raums')}</p>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {taken.slice(0, 8).map((t, i) => (
                  <li key={`${t.start}-${i}`}>
                    {showMoment(t.start)}
                    {t.end ? ` – ${showMoment(t.end)}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <StepNav
            onBack={() => setStep(1)}
            onNext={() => {
              if (!flow.validateStep(2)) return false;
              if (conflict) return tx('Der Raum ist in dieser Zeit bereits belegt.');
            }}
            nextStepLabel={tx('Kontaktdaten')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Mieter')} description={tx('Wer bucht den Raum und wofür?')} needs={['beginn', 'ende']}>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Bound form={form} name="vorname" />
            <Bound form={form} name="nachname" />
          </div>
          <Bound form={form} name="verein" />
          <Bound form={form} name="verein_webseite" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Bound form={form} name="email" />
            <Bound form={form} name="telefon" />
          </div>
          <Bound form={form} name="anlass" rows={3} />
          <StepNav
            onBack={() => setStep(2)}
            onNext={() => flow.validateStep(3)}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Speichern')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[
              { key: 'buchungsstatus', label: tx('Buchungsstatus'), value: tx('Angefragt') },
              { key: 'zahlungsstatus', label: tx('Zahlungsstatus'), value: tx('Offen') },
            ]}
            whatHappensNext={tx('Die Buchung wird als Anfrage gespeichert. Den Mietpreis berechnet das System.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Anfrage bestätigen'), href: '#/intents/buchung-bestaetigen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
          whatHappensNext={tx('Du kannst die Anfrage jetzt direkt bestätigen.')}
        />
      )}
    </IntentWizardShell>
  );
}
