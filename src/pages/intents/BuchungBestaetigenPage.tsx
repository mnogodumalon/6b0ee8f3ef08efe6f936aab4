/**
 * Buchung bestätigen oder absagen — 3-Schritt-Wizard.
 * Steps: 1) Angefragte Buchung wählen → 2) Daten und Verordnung prüfen → 3) Bestätigen oder absagen.
 * Reads: buchungen (inkl. Termin-Name). Writes: buchungen.buchungsstatus (update über useBuchungBestaetigenFlow).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep (variants), SuccessStep (undo).
 */
import { useState } from 'react';
import { IconFileCheck, IconFileOff } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { StatusBadge } from '@/components/blocks/StatusBadge';
import { fieldText, fieldLookup } from '@/lib/journey';
import { useBuchungBestaetigenFlow } from '@/lib/journey/flows/BuchungBestaetigen';
import { tx } from '@/i18n';

export default function BuchungBestaetigenPage() {
  const [step, setStep] = useState(1);
  const flow = useBuchungBestaetigenFlow({
    steps: { buchungen: 1 },
    items: {
      buchungen: (r, ctx) => ({
        id: r.id,
        title: `${fieldText(r, 'vorname')} ${fieldText(r, 'nachname')}`.trim(),
        subtitle: ctx.ref('termin') ?? undefined,
        status: fieldLookup(r, 'buchungsstatus') ?? undefined,
      }),
    },
    where: {
      buchungen: r => (fieldLookup(r, 'buchungsstatus')?.key ?? 'angefragt') === 'angefragt',
    },
  });

  const pick = flow.pick('buchungen');
  const record = pick.selectedId ? flow.picks.buchungen.recordOf(pick.selectedId) : undefined;
  const hasVerordnung = record ? record.fields.hat_verordnung === true : false;
  const hasDatei = record ? Boolean(record.fields.verordnung_datei) : false;
  const kasse = record ? fieldLookup(record, 'krankenkasse') : null;
  const status = record ? fieldLookup(record, 'buchungsstatus') : null;

  const rows: Array<{ label: string; value: string }> = record
    ? [
        { label: tx('Termin'), value: flow.picks.buchungen.refLabel(record, 'termin') ?? '—' },
        { label: tx('Telefon'), value: fieldText(record, 'telefon') || '—' },
        { label: tx('Krankenkasse'), value: kasse?.label ?? '—' },
        { label: tx('Beschwerden'), value: fieldText(record, 'beschwerden') || '—' },
      ]
    : [];

  return (
    <IntentWizardShell
      title={tx('Buchung bestätigen oder absagen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Prüfe eine angefragte Buchung und bestätige oder sage sie ab.'),
        needs: [tx('Verordnung der Patientin oder des Patienten')],
      }}
    >
      <WizardStep label={tx('Buchung')} description={tx('Welche angefragte Buchung möchtest du prüfen?')}>
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...pick}
          avatar="initials"
          searchPlaceholder={tx('Name suchen …')}
          emptyText={tx('Aktuell gibt es keine angefragten Buchungen.')}
        />
      </WizardStep>

      <WizardStep label={tx('Prüfen')} description={tx('Kontrolliere die Angaben und die Verordnung.')}>
        {record ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-lg font-semibold text-foreground min-w-0 truncate">
                  {`${fieldText(record, 'vorname')} ${fieldText(record, 'nachname')}`.trim()}
                </p>
                <StatusBadge statusKey={status?.key} label={status?.label} />
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rows.map(r => (
                  <div key={r.label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{r.label}</dt>
                    <dd className="text-sm text-foreground break-words">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div
              className={
                hasVerordnung && hasDatei
                  ? 'flex items-start gap-3 rounded-2xl p-4 bg-emerald-100 text-emerald-800'
                  : 'flex items-start gap-3 rounded-2xl p-4 bg-amber-100 text-amber-800'
              }
            >
              {hasVerordnung && hasDatei ? (
                <IconFileCheck size={24} className="shrink-0" />
              ) : (
                <IconFileOff size={24} className="shrink-0" />
              )}
              <p className="text-sm">
                {hasVerordnung && hasDatei
                  ? tx('Eine Verordnung liegt als Datei vor.')
                  : hasVerordnung
                    ? tx('Es wird eine Verordnung angegeben, aber es wurde keine Datei hochgeladen.')
                    : tx('Es liegt keine Verordnung vor.')}
              </p>
            </div>
            <StepNav onBack={() => setStep(1)} onNext={() => true} nextStepLabel={tx('Entscheidung')} />
          </div>
        ) : (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
          </StepNav>
        )}
      </WizardStep>

      <WizardStep label={tx('Entscheidung')} description={tx('Bestätige die Buchung oder sage sie ab.')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            variants={flow.actions}
            whatHappensNext={tx('Bei einer Absage wird der Termin wieder frei.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          actions={{ copy: false, print: false }}
          next={[
            { label: tx('Nächste Buchung prüfen'), onClick: () => flow.reset() },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
