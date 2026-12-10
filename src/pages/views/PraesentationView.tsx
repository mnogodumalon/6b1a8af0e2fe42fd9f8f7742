/**
 * src/pages/views/PraesentationView.tsx — the view „Präsentation“ (beamer / kiosk surface).
 * ROUTE #/ansicht/praesentation — LIVE every 10 s via useLiveRecords.
 * Shows each room with its upcoming, non-cancelled bookings (no names) and the booking QR.
 */
import { format, parseISO, isValid } from 'date-fns';
import { useLiveRecords } from '@/hooks/useLiveRecords';
import { tx, dateFnsLocale } from '@/i18n';
import { countOf } from '@/config/plan';
import { lookupKey } from '@/lib/formatters';
import { extractRecordId } from '@/services/livingAppsService';
import { useClock } from '@/lib/polish';
import { RaumBuchenQr } from '@/components/widgets/JoinQr';

const BODY = { fontSize: 'clamp(1.5rem, 2.8vh, 3rem)' } as const;
const SMALL = { fontSize: 'clamp(1.25rem, 2.2vh, 2.25rem)' } as const;
const HEAD = { fontSize: 'clamp(2rem, 4.5vh, 4.5rem)' } as const;

function fmt(s: string | undefined, pattern: string) {
  if (!s) return '—';
  const d = parseISO(s);
  return isValid(d) ? format(d, pattern, { locale: dateFnsLocale() }) : '—';
}

export default function PraesentationView() {
  const raeume = useLiveRecords('raeume', { intervalMs: 10000 });
  const buchungen = useLiveRecords('buchungen', { intervalMs: 10000 });
  const clock = useClock();
  const now = format(clock, "yyyy-MM-dd'T'HH:mm");

  const upcoming = buchungen.records
    .filter(b => lookupKey(b.fields.buchungsstatus) !== 'abgesagt' && (b.fields.ende ?? b.fields.beginn ?? '') >= now)
    .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''));
  const live = !raeume.stale && !buchungen.stale;

  return (
    <main className="min-h-dvh bg-background p-10 text-foreground">
      <header className="flex flex-wrap items-center justify-between gap-6">
        <h1 className="font-semibold" style={HEAD}>{tx('Belegung im Bürgerhaus')}</h1>
        <div className="flex items-center gap-6" style={SMALL}>
          {live && (
            <span className="inline-flex items-center gap-2 font-medium text-emerald-600">
              <span className="inline-block h-3 w-3 rounded-full bg-emerald-500" />{tx('Live')}
            </span>
          )}
          <span className="text-muted-foreground">{countOf('buchungen', upcoming.length, tx('Buchungen'))}</span>
        </div>
      </header>

      {raeume.error && raeume.records.length === 0 && (
        <p role="alert" data-live-error className="mt-4 text-destructive" style={BODY}>
          {raeume.unauthorized ? tx('Bitte melde dich an, um diese Ansicht zu sehen.') : tx('Die Daten konnten nicht geladen werden.')}
        </p>
      )}
      {buchungen.error && buchungen.records.length === 0 && (
        <p role="alert" data-live-error className="mt-4 text-destructive" style={BODY}>
          {buchungen.unauthorized ? tx('Bitte melde dich an, um diese Ansicht zu sehen.') : tx('Die Daten konnten nicht geladen werden.')}
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_auto]">
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {raeume.records.map(r => {
            const list = upcoming.filter(b => extractRecordId(b.fields.raum) === r.record_id).slice(0, 6);
            return (
              <section key={r.record_id} className="rounded-2xl border bg-card p-6 overflow-hidden">
                <h2 className="font-semibold" style={BODY}>{r.fields.bezeichnung?.label ?? '—'}</h2>
                {list.length === 0 ? (
                  <p className="mt-3 text-emerald-600" style={SMALL}>{tx('Frei')}</p>
                ) : (
                  <ul className="mt-3 space-y-2" style={SMALL}>
                    {list.map(b => (
                      <li key={b.record_id} className="flex flex-wrap justify-between gap-x-4">
                        <span className="font-medium">{fmt(b.fields.beginn, 'EEE dd.MM. HH:mm')} – {fmt(b.fields.ende, 'HH:mm')}</span>
                        <span className="text-muted-foreground">{b.fields.buchungsstatus?.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
        <div className="rounded-2xl border bg-card p-6" style={SMALL}>
          <p className="mb-3 font-medium">{tx('Raum online buchen')}</p>
          <RaumBuchenQr />
        </div>
      </div>
    </main>
  );
}
