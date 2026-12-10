import { useMemo, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { IconCalendarPlus, IconClock, IconInbox, IconCash, IconCalendarCheck, IconRuler2, IconArmchair, IconPhone, IconMail, IconWorld, IconSparkles } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf } from '@/config/plan';
import type { EnrichedBuchungen } from '@/types/enriched';
import type { Raeume } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { formatCurrency, lookupKey } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatCard, StatCardRow } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MediaThumbnail } from '@/components/widgets/MediaViewer';

function toDate(s?: string): Date | null {
  if (!s) return null;
  const d = parseISO(s);
  return isValid(d) ? d : null;
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { raeume } = data;
  const clock = useClock();

  const footerFor = (b: EnrichedBuchungen) => {
    if (lookupKey(b.fields.buchungsstatus) !== 'angefragt') return undefined;
    const go = flowActionFor('buchungen', 'buchungsstatus', b.record_id, 'bestaetigt');
    return go ? { label: tx('Anfrage bestätigen'), onClick: go } : undefined;
  };
  const crud = useEntityCrud(data, {
    footer: (top) => (top.type === 'buchungen' ? footerFor(top.record as EnrichedBuchungen) : undefined),
  });
  const enrichedBuchungen = crud.enriched.buchungen;

  const [roomId, setRoomId] = useState<string | null>(null);
  const [hours, setHours] = useState('');

  const now = format(clock, "yyyy-MM-dd'T'HH:mm");
  const active = useMemo(
    () => enrichedBuchungen.filter(b => lookupKey(b.fields.buchungsstatus) !== 'abgesagt'),
    [enrichedBuchungen],
  );
  const upcoming = useMemo(
    () => active
      .filter(b => (b.fields.ende ?? b.fields.beginn ?? '') >= now)
      .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? '')),
    [active, now],
  );
  const angefragt = useMemo(
    () => upcoming.filter(b => lookupKey(b.fields.buchungsstatus) === 'angefragt'),
    [upcoming],
  );
  const offeneZahlung = useMemo(
    () => active.filter(b => lookupKey(b.fields.zahlungsstatus) === 'offen'),
    [active],
  );
  const bestaetigtKommend = upcoming.filter(b => lookupKey(b.fields.buchungsstatus) === 'bestaetigt');
  const offeneSumme = offeneZahlung.reduce((s, b) => s + (b.fields.mietpreis ?? 0), 0);

  const room: Raeume | undefined = raeume.find(r => r.record_id === roomId);
  const visibleRooms = room ? [room] : raeume;
  const roomName = (r: Raeume) => r.fields.bezeichnung?.label ?? '—';
  const personOf = (b: EnrichedBuchungen) =>
    b.fields.verein || [b.fields.vorname, b.fields.nachname].filter(Boolean).join(' ') || '—';
  const fmt = (s?: string) => {
    const d = toDate(s);
    return d ? format(d, 'EEE dd.MM. HH:mm', { locale: dateFnsLocale() }) : '—';
  };
  const statusWord = (b: EnrichedBuchungen) => {
    const st = lookupKey(b.fields.buchungsstatus);
    const cls = st === 'bestaetigt' ? 'text-emerald-600' : 'text-amber-600';
    return <span className={`font-medium ${cls}`}>{b.fields.buchungsstatus?.label ?? '—'}</span>;
  };
  const payWord = (b: EnrichedBuchungen) => {
    const pk = lookupKey(b.fields.zahlungsstatus);
    const cls = pk === 'bezahlt' ? 'text-emerald-600' : 'text-amber-600';
    return <span className={cls}>{b.fields.zahlungsstatus?.label ?? '—'}</span>;
  };

  const openOf = (id: string) => {
    const r = enrichedBuchungen.find(x => x.record_id === id);
    if (r) crud.buchungen.openDetail(r);
  };

  const hoursNum = parseFloat(hours.replace(',', '.'));
  const rate = room?.fields.stundensatz;
  const price = rate != null && Number.isFinite(hoursNum) && hoursNum > 0 ? rate * hoursNum : null;

  const nextAnfrage = angefragt[0];
  const context = angefragt.length > 0
    ? tx`${gruss(clock)} ${namen(angefragt.map(b => personOf(b)))} wartet auf deine Prüfung.`
    : bestaetigtKommend.length > 0
      ? tx`${gruss(clock)} Als Nächstes: ${personOf(bestaetigtKommend[0])} am ${fmt(bestaetigtKommend[0].fields.beginn)}.`
      : tx`${gruss(clock)} Aktuell sind keine Buchungen anstehend.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{tx('Bürgerhaus')}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        {crud.buchungen.canWrite && (
          <Button onClick={() => crud.buchungen.openCreate(roomId ? { raum: roomId } : {})}>
            <IconCalendarPlus size={16} className="shrink-0" />
            {tx('Buchung erfassen')}
          </Button>
        )}
      </div>

      <DashboardGrid
        variant="split"
        kpis={
          <StatCardRow>
            <StatCard
              title={tx('Neue Anfragen')}
              value={angefragt.length}
              description={nextAnfrage ? tx`Nächste: ${fmt(nextAnfrage.fields.beginn)}` : tx('Alles geprüft')}
              icon={<IconInbox size={18} className="text-muted-foreground" />}
              tone={angefragt.length > 0 ? 'warning' : 'default'}
            />
            <StatCard
              title={tx('Offene Zahlungen')}
              value={offeneZahlung.length}
              description={offeneZahlung.length > 0 ? tx`${formatCurrency(offeneSumme)} ausstehend` : tx('Alles bezahlt')}
              icon={<IconCash size={18} className="text-muted-foreground" />}
            />
            <StatCard
              title={tx('Bestätigt kommend')}
              value={bestaetigtKommend.length}
              description={bestaetigtKommend[0] ? tx`Nächste: ${fmt(bestaetigtKommend[0].fields.beginn)}` : tx('Noch nichts geplant')}
              icon={<IconCalendarCheck size={18} className="text-muted-foreground" />}
            />
          </StatCardRow>
        }
        primary={
          <div className="rounded-xl border bg-card overflow-hidden">
            <div className="p-4 border-b space-y-3">
              <h2 className="font-semibold">{tx('Belegung der Räume')}</h2>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant={roomId ? 'outline' : 'default'} onClick={() => setRoomId(null)}>
                  {tx('Alle Räume')}
                </Button>
                {raeume.map(r => (
                  <Button
                    key={r.record_id}
                    size="sm"
                    variant={roomId === r.record_id ? 'default' : 'outline'}
                    onClick={() => setRoomId(roomId === r.record_id ? null : r.record_id)}
                  >
                    {roomName(r)}
                  </Button>
                ))}
              </div>
            </div>

            {room && (
              <div className="p-4 border-b grid gap-4 sm:grid-cols-[160px_1fr]">
                <div className="space-y-2 min-w-0">
                  {room.fields.foto && <MediaThumbnail src={room.fields.foto} alt={roomName(room)} className="w-full h-28 rounded-lg" />}
                  {room.fields.lageplan && (
                    <div className="text-xs text-muted-foreground">
                      {tx('Lageplan')}
                      <MediaThumbnail src={room.fields.lageplan} alt={tx('Lageplan')} className="w-full h-20 rounded-lg mt-1" />
                    </div>
                  )}
                </div>
                <div className="space-y-2 text-sm min-w-0">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {room.fields.groesse_qm != null && (
                      <span className="inline-flex items-center gap-1"><IconRuler2 size={14} className="shrink-0" />{room.fields.groesse_qm} m²</span>
                    )}
                    {room.fields.bestuhlung && (
                      <span className="inline-flex items-center gap-1"><IconArmchair size={14} className="shrink-0" />{room.fields.bestuhlung.label}</span>
                    )}
                    {rate != null && <span className="font-medium">{formatCurrency(rate)} {tx('pro Stunde')}</span>}
                  </div>
                  {(room.fields.ausstattung?.length ?? 0) > 0 && (
                    <p><span className="text-muted-foreground">{tx('Ausstattung')}: </span>{room.fields.ausstattung!.map(a => a.label).join(', ')}</p>
                  )}
                  {(room.fields.veranstaltungsarten?.length ?? 0) > 0 && (
                    <p><span className="text-muted-foreground">{tx('Geeignet für')}: </span>{room.fields.veranstaltungsarten!.map(a => a.label).join(', ')}</p>
                  )}
                  {room.fields.letzte_reinigung && (
                    <p className="inline-flex items-center gap-1 text-muted-foreground">
                      <IconSparkles size={14} className="shrink-0" />
                      {tx('Zuletzt gereinigt')}: {(() => { const d = toDate(room.fields.letzte_reinigung); return d ? format(d, 'dd.MM.yyyy HH:mm:ss') : '—'; })()}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                    <span>{tx('Hausmeister')}: {[room.fields.hausmeister_vorname, room.fields.hausmeister_nachname].filter(Boolean).join(' ') || '—'}</span>
                    {room.fields.hausmeister_telefon && (
                      <a className="inline-flex items-center gap-1 hover:underline" href={`tel:${room.fields.hausmeister_telefon}`}><IconPhone size={14} className="shrink-0" />{room.fields.hausmeister_telefon}</a>
                    )}
                    {room.fields.hausmeister_email && (
                      <a className="inline-flex items-center gap-1 hover:underline" href={`mailto:${room.fields.hausmeister_email}`}><IconMail size={14} className="shrink-0" />{room.fields.hausmeister_email}</a>
                    )}
                    {room.fields.hausverwaltung_webseite && (
                      <a className="inline-flex items-center gap-1 hover:underline" href={room.fields.hausverwaltung_webseite} target="_blank" rel="noreferrer"><IconWorld size={14} className="shrink-0" />{tx('Hausverwaltung')}</a>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Input
                      className="w-28"
                      inputMode="decimal"
                      placeholder={tx('Stunden')}
                      value={hours}
                      onChange={e => setHours(e.target.value)}
                    />
                    <span className="text-sm">
                      {price != null ? tx`Mietpreis: ${formatCurrency(price)}` : tx('Dauer eintragen für den Mietpreis')}
                    </span>
                    {crud.buchungen.canWrite && (
                      <Button
                        size="sm"
                        onClick={() => crud.buchungen.openCreate({
                          raum: room.record_id,
                          ...(Number.isFinite(hoursNum) && hoursNum > 0 ? { mietdauer_stunden: hoursNum } : {}),
                          ...(price != null ? { mietpreis: price } : {}),
                        })}
                      >
                        {tx('Jetzt buchen')}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="divide-y">
              {visibleRooms.map(r => {
                const list = upcoming.filter(b => extractRecordId(b.fields.raum) === r.record_id);
                return (
                  <div key={r.record_id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-medium">{roomName(r)}</h3>
                      <span className="text-xs text-muted-foreground">{countOf('buchungen', list.length, appLabel('buchungen'))}</span>
                    </div>
                    {list.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{tx('Keine kommenden Buchungen — der Raum ist frei.')}</p>
                    ) : (
                      <ul className="space-y-1">
                        {list.map(b => (
                          <li key={b.record_id}>
                            <button
                              type="button"
                              onClick={() => crud.buchungen.openDetail(b)}
                              className="w-full text-left rounded-lg px-3 py-2 hover:bg-muted flex flex-wrap items-center gap-x-3 gap-y-0.5"
                            >
                              <span className="inline-flex items-center gap-1 text-sm font-medium">
                                <IconClock size={14} className="shrink-0" />
                                {fmt(b.fields.beginn)} – {(() => { const d = toDate(b.fields.ende); return d ? format(d, 'HH:mm') : '—'; })()}
                              </span>
                              <span className="text-xs">{statusWord(b)} · {payWord(b)}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        }
        aside={
          <>
            <WorkList
              title={tx('Neue Anfragen prüfen')}
              icon={<IconInbox size={16} />}
              items={angefragt.map(b => {
                const go = flowActionFor('buchungen', 'buchungsstatus', b.record_id, 'bestaetigt');
                return {
                  id: b.record_id,
                  title: personOf(b),
                  secondLine: <><span className="font-medium text-amber-600">{b.raumName}</span><span className="text-muted-foreground"> · {fmt(b.fields.beginn)}</span></>,
                  action: go ? { label: tx('Bestätigen'), onClick: go } : undefined,
                };
              })}
              onItemClick={openOf}
              empty={{ text: tx('Keine offenen Anfragen — alles geprüft.') }}
            />
            <WorkList
              title={tx('Offene Zahlungen')}
              icon={<IconCash size={16} />}
              items={offeneZahlung
                .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''))
                .map(b => ({
                  id: b.record_id,
                  title: personOf(b),
                  secondLine: <><span className="font-medium text-amber-600">{formatCurrency(b.fields.mietpreis ?? 0)}</span><span className="text-muted-foreground"> · {b.raumName} · {fmt(b.fields.beginn)}</span></>,
                }))}
              onItemClick={openOf}
              empty={{ text: tx('Alle Mieten sind bezahlt.') }}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
