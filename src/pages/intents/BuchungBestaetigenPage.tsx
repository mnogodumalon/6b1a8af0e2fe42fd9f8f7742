/**
 * Buchungsanfrage bestätigen — 3-Schritt-Wizard.
 * Steps: 1) Offene Anfrage auswählen → 2) Raum, Zeit, Mietdauer, Mietpreis und Anlass prüfen → 3) Bestätigen.
 * Reads: buchungen (angefragt, Raumname über die Referenz). Writes: buchungen (buchungsstatus = bestaetigt, updateBuchungenEntry via Flow-Hook).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldDate, fieldNumber, formatFieldValue } from '@/lib/journey';
import { useBuchungBestaetigenFlow } from '@/lib/journey/flows/BuchungBestaetigen';
import { tx } from '@/i18n';

export default function BuchungBestaetigenPage() {
  const [step, setStep] = useState(1);
  const flow = useBuchungBestaetigenFlow({
    steps: { buchungen: 1 },
    items: {
      buchungen: (b, ctx) => {
        const name = `${fieldText(b, 'vorname')} ${fieldText(b, 'nachname')}`.trim();
        const verein = fieldText(b, 'verein');
        const beginn = fieldDate(b, 'beginn');
        return {
          id: b.id,
          title: verein ? `${name} (${verein})` : name,
          subtitle: [ctx.ref('raum'), beginn ? formatFieldValue('buchungen', 'beginn', beginn) : '']
            .filter(Boolean).join(' · '),
        };
      },
    },
  });

  const rec = flow.targets.buchungen.record;
  const raumName = rec ? flow.picks.buchungen.refLabel(rec, 'raum') : undefined;
  const beginn = rec ? fieldDate(rec, 'beginn') : null;
  const ende = rec ? fieldDate(rec, 'ende') : null;
  const dauer = rec ? fieldNumber(rec, 'mietdauer_stunden') : null;
  const preis = rec ? fieldNumber(rec, 'mietpreis') : null;
  const anlass = rec ? fieldText(rec, 'anlass') : '';
  const verein = rec ? fieldText(rec, 'verein') : '';
  const anfrager = rec ? `${fieldText(rec, 'vorname')} ${fieldText(rec, 'nachname')}`.trim() : '';

  const rows: Array<{ label: string; value: string }> = [
    { label: tx('Anfrage von'), value: verein ? `${anfrager} (${verein})` : anfrager },
    { label: tx('Raum'), value: raumName ?? '—' },
    { label: tx('Beginn'), value: beginn ? formatFieldValue('buchungen', 'beginn', beginn) : '—' },
    { label: tx('Ende'), value: ende ? formatFieldValue('buchungen', 'ende', ende) : '—' },
    { label: tx('Mietdauer'), value: dauer !== null ? tx`${dauer} Stunden` : '—' },
    { label: tx('Mietpreis'), value: preis !== null ? formatFieldValue('buchungen', 'mietpreis', preis) : '—' },
    { label: tx('Anlass'), value: anlass || '—' },
  ];

  return (
    <IntentWizardShell
      title={tx('Buchungsanfrage bestätigen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine eingegangene Anfrage prüfen und zusagen.'),
        needs: [tx('Eine offene Buchungsanfrage')],
      }}
    >
      <WizardStep label={tx('Anfrage')} description={tx('Welche offene Anfrage willst du bearbeiten?')}>
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...flow.pick('buchungen')}
          avatar="initials"
          searchPlaceholder={tx('Name oder Verein suchen …')}
          emptyText={tx('Es liegt keine offene Buchungsanfrage vor.')}
        />
      </WizardStep>

      <WizardStep label={tx('Prüfen')} description={tx('Passen Raum, Zeit und Preis zur Anfrage?')}>
        {!rec ? (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
          </StepNav>
        ) : (
          <div className="space-y-4">
            <dl className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {rows.map(r => (
                <div key={r.label} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-4">
                  <dt className="text-sm text-muted-foreground sm:w-40 sm:shrink-0">{r.label}</dt>
                  <dd className="min-w-0 break-words text-sm font-medium text-foreground">{r.value}</dd>
                </div>
              ))}
            </dl>
            <StepNav
              onBack={() => setStep(1)}
              onNext={() => flow.validateStep(1)}
              nextStepLabel={tx('Bestätigen')}
            />
          </div>
        )}
      </WizardStep>

      <WizardStep label={tx('Bestätigen')} description={tx('Mit der Bestätigung wird die Anfrage zur Buchung.')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'buchungsstatus', label: tx('Neuer Status'), value: tx('Bestätigt') }]}
            confirmLabel={tx('Buchung bestätigen')}
            whatHappensNext={tx('Die Anfrage gilt danach als bestätigte Buchung und blockiert den Raum im gewählten Zeitraum.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          facts={rows.slice(1, 4)}
          whatHappensNext={tx('Die Buchung ist bestätigt. Falls nötig, kannst du die Bestätigung hier noch zurücknehmen.')}
          next={[
            { label: tx('Weitere Anfrage bestätigen') },
            { label: tx('Buchung absagen'), href: '#/intents/buchung-absagen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
