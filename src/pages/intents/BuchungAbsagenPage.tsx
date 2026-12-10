/**
 * Buchung absagen — 4-Schritt-Wizard.
 * Steps: 1) Anfrage oder bestätigte Buchung wählen → 2) Absage bestätigen → 3) Zahlungsstatus (optional) → 4) Prüfen & absagen.
 * Reads: buchungen (Auswahl, Anzeige von Raum, Zeitraum, Mieter, Status). Writes: buchungen (buchungsstatus = abgesagt, optional zahlungsstatus).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconCalendarOff, IconInfoCircle } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldDate, fieldLookup } from '@/lib/journey';
import { useBuchungAbsagenFlow } from '@/lib/journey/flows/BuchungAbsagen';
import { tx } from '@/i18n';

function fmtDateTime(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy HH:mm');
  } catch {
    return iso;
  }
}

export default function BuchungAbsagenPage() {
  const [step, setStep] = useState(1);

  const flow = useBuchungAbsagenFlow({
    steps: { buchungen: 1, buchungen2: 2, zahlungsstatus: 3 },
    items: {
      buchungen: (b, ctx) => {
        const name = `${fieldText(b, 'vorname')} ${fieldText(b, 'nachname')}`.trim();
        const verein = fieldText(b, 'verein');
        const von = fmtDateTime(fieldDate(b, 'beginn'));
        const bis = fmtDateTime(fieldDate(b, 'ende'));
        return {
          id: b.id,
          title: verein ? `${name} (${verein})` : name,
          subtitle: [ctx.ref('raum'), von && bis ? `${von} – ${bis}` : von].filter(Boolean).join(' · '),
          status: fieldLookup(b, 'buchungsstatus') ?? undefined,
        };
      },
    },
  });

  const picked = flow.targets.buchungen.record;
  const pickedId = flow.targets.buchungen.selectedId;
  const syncedId = flow.targets.buchungen2.selectedId;

  // The optional payment step works on the same record: take the picked record over into the second pick.
  useEffect(() => {
    if (!pickedId || !picked || syncedId === pickedId) return;
    flow.picks.buchungen2.adopt(picked);
    flow.targets.buchungen2.onSelect(pickedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per picked record
  }, [pickedId, picked, syncedId]);

  const missingPick = (
    <StepNav onBack={() => setStep(1)} nextDisabled>
      {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
    </StepNav>
  );

  const facts = picked
    ? [
        { label: tx('Raum'), value: flow.picks.buchungen.refLabel(picked, 'raum') ?? '—' },
        {
          label: tx('Zeitraum'),
          value: `${fmtDateTime(fieldDate(picked, 'beginn'))} – ${fmtDateTime(fieldDate(picked, 'ende'))}`,
        },
        {
          label: tx('Mieter'),
          value:
            `${fieldText(picked, 'vorname')} ${fieldText(picked, 'nachname')}`.trim() +
            (fieldText(picked, 'verein') ? ` (${fieldText(picked, 'verein')})` : ''),
        },
        { label: tx('Buchungsstatus'), value: fieldLookup(picked, 'buchungsstatus')?.label ?? '—' },
        { label: tx('Zahlungsstatus'), value: fieldLookup(picked, 'zahlungsstatus')?.label ?? '—' },
      ]
    : [];

  return (
    <IntentWizardShell
      title={tx('Buchung absagen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine Anfrage oder Buchung absagen und die Zeit wieder freigeben.'),
        needs: [tx('Name oder Verein des Mieters')],
      }}
    >
      <WizardStep
        label={tx('Buchung')}
        heading={tx('Buchung auswählen')}
        description={tx('Welche angefragte oder bestätigte Buchung soll abgesagt werden?')}
      >
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...flow.pick('buchungen')}
          searchPlaceholder={tx('Name oder Verein suchen …')}
          emptyText={tx('Es gibt keine angefragte oder bestätigte Buchung, die abgesagt werden kann.')}
        />
      </WizardStep>

      <WizardStep
        label={tx('Absage')}
        heading={tx('Absage bestätigen')}
        description={tx('Prüfe, ob das wirklich die Buchung ist, die wegfällt.')}
      >
        {picked ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="flex items-center gap-2 border-b border-border bg-muted px-4 py-3 text-sm font-medium text-foreground">
                <IconCalendarOff size={18} className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 truncate">{tx('Diese Buchung wird abgesagt')}</span>
              </div>
              <dl className="divide-y divide-border">
                {facts.map(f => (
                  <div key={f.label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="min-w-0 break-words text-right font-medium text-foreground">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex items-start gap-2 rounded-xl bg-blue-100 px-4 py-3 text-sm text-blue-700">
              <IconInfoCircle size={18} className="mt-0.5 shrink-0" />
              <span>{tx('Der Status wird auf „abgesagt“ gesetzt, der Zeitraum ist danach wieder frei.')}</span>
            </div>
            <StepNav
              onBack={() => setStep(1)}
              onNext={() => flow.validateStep(2)}
              nextStepLabel={tx('Zahlungsstatus')}
            />
          </div>
        ) : (
          missingPick
        )}
      </WizardStep>

      <WizardStep
        label={tx('Zahlung')}
        heading={tx('Zahlungsstatus')}
        description={tx('Optional: Wurde die Miete schon bezahlt, setze den Status auf „erstattet“.')}
      >
        {picked ? (
          <div className="space-y-4">
            <Bound form={flow.forms.buchungen2} name="zahlungsstatus" allowClear />
            <StepNav
              onBack={() => setStep(2)}
              onNext={() => flow.validateStep(3)}
              nextStepLabel={tx('Prüfen')}
            />
          </div>
        ) : (
          missingPick
        )}
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            variants={flow.actions}
            whatHappensNext={tx('Die Buchung steht danach auf „abgesagt“ und der Zeitraum ist wieder buchbar.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          title={tx('Buchung abgesagt')}
          next={[
            { label: tx('Anfrage bestätigen'), href: '#/intents/buchung-bestaetigen' },
            { label: tx('Buchung telefonisch erfassen'), href: '#/intents/buchung-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
          whatHappensNext={tx('Der Zeitraum ist wieder frei. Mit „Absage zurücknehmen“ wird die Buchung wieder zur Anfrage.')}
        />
      )}
    </IntentWizardShell>
  );
}
