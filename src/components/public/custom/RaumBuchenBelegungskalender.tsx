// block-brief: 55b52443dc23
import { useMemo, useState } from 'react';
import type { DisplayBlockContract } from '@/lib/journey/usePublicEntry';
import { Button } from '@/components/ui/button';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';

const START_HOUR = 6;
const END_HOUR = 24;
const ROW_PX = 28;
const DAY_MS = 86400000;

function parseDate(s: string | undefined): Date | null {
  if (!s) return null;
  const de = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T,]+(\d{1,2}):(\d{2}))?/);
  if (de) return new Date(+de[3], +de[2] - 1, +de[1], +(de[4] ?? 0), +(de[5] ?? 0));
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function mondayOf(d: Date): Date {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

const fmtDay = (d: Date) => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtTime = (d: Date) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export default function RaumBuchenBelegungskalender(props: DisplayBlockContract) {
  const records = props.lists['buchungen'] ?? Object.values(props.lists)[0] ?? [];

  const parsed = useMemo(
    () =>
      records.map((r) => ({
        id: r.id,
        start: parseDate(r.values.beginn),
        end: parseDate(r.values.ende),
      })),
    [records],
  );

  const [weekStart, setWeekStart] = useState<Date>(() => {
    const first = parsed.find((p) => p.start);
    return mondayOf(first?.start ?? new Date());
  });

  const days = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY_MS + 3600000 * 0));
  const shift = (n: number) =>
    setWeekStart((w) => {
      const x = new Date(w);
      x.setDate(x.getDate() + 7 * n);
      return x;
    });

  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
  const gridHeight = hours.length * ROW_PX;

  const barsFor = (day: Date) => {
    const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const from = dayStart + START_HOUR * 3600000;
    const to = dayStart + END_HOUR * 3600000;
    return parsed.flatMap((p) => {
      if (!p.start || !p.end) return [];
      const s = Math.max(p.start.getTime(), from);
      const e = Math.min(p.end.getTime(), to);
      if (e <= s) return [];
      return [
        {
          key: p.id,
          top: ((s - from) / 3600000) * ROW_PX,
          height: Math.max(((e - s) / 3600000) * ROW_PX, 6),
        },
      ];
    });
  };

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);

  return (
    <section className="space-y-3 font-sans" aria-label="Belegungskalender">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" className="min-h-11 min-w-11" onClick={() => shift(-1)} aria-label="Vorherige Woche">
          <IconChevronLeft size={20} />
        </Button>
        <p className="text-sm font-medium text-center">
          {fmtDay(weekStart)} – {fmtDay(weekEnd)}
        </p>
        <Button type="button" variant="outline" className="min-h-11 min-w-11" onClick={() => shift(1)} aria-label="Nächste Woche">
          <IconChevronRight size={20} />
        </Button>
      </div>

      <div className="overflow-x-auto rounded-md border border-border">
        <div className="flex min-w-[560px]">
          <div className="w-12 shrink-0 border-r border-border bg-muted">
            <div className="h-8 border-b border-border" />
            <div className="relative" style={{ height: gridHeight }}>
              {hours.map((h) => (
                <div key={h} className="text-[11px] text-muted-foreground pr-1 text-right border-t border-border first:border-t-0" style={{ height: ROW_PX }}>
                  {String(h).padStart(2, '0')}:00
                </div>
              ))}
            </div>
          </div>
          {days.map((day) => (
            <div key={day.toISOString()} className="flex-1 min-w-[72px] border-r border-border last:border-r-0">
              <div className="h-8 border-b border-border bg-muted text-xs font-medium flex items-center justify-center">
                {day.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}
              </div>
              <div className="relative" style={{ height: gridHeight }}>
                {hours.map((h) => (
                  <div key={h} className="border-t border-border first:border-t-0" style={{ height: ROW_PX }} />
                ))}
                {barsFor(day).map((b) => (
                  <div
                    key={b.key}
                    aria-hidden="true"
                    className="absolute inset-x-1 rounded-sm border border-border bg-muted-foreground/40 text-[10px] text-foreground flex items-center justify-center overflow-hidden"
                    style={{
                      top: b.top,
                      height: b.height,
                      backgroundImage:
                        'repeating-linear-gradient(135deg, transparent 0 4px, rgba(0,0,0,0.12) 4px 6px)',
                    }}
                  >
                    belegt
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">Grau schraffierte Balken sind belegt, leere Zeiten sind frei.</p>

      {records.length > 0 && (
        <ul className="space-y-1 text-sm">
          {records.map((r, i) => {
            const p = parsed[i];
            return (
              <li key={r.id} data-block-value={JSON.stringify(r.id)} className="rounded-md border border-border bg-muted px-3 py-2 text-muted-foreground">
                {p.start && p.end ? (
                  <>
                    Belegt: {fmtDay(p.start)} {fmtTime(p.start)} – {fmtDay(p.end) === fmtDay(p.start) ? '' : `${fmtDay(p.end)} `}
                    {fmtTime(p.end)}
                  </>
                ) : (
                  <>
                    Belegt: {r.values.beginn} – {r.values.ende}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
