import { useMemo, useState } from 'react';
import { addMinutes, format, isSameDay, isAfter, parseISO, startOfWeek, endOfWeek, isWithinInterval } from 'date-fns';
import { IconCalendarPlus, IconCheck, IconX, IconCalendarEvent, IconClock } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf } from '@/config/plan';
import type { FreieTermine, Buchungen } from '@/types/app';
import { LOOKUP_OPTIONS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { DashboardGrid } from '@/components/DashboardGrid';
import { WorkList } from '@/components/WorkList';
import { StatCard, StatCardRow } from '@/components/StatCard';
import { Button } from '@/components/ui/button';
import { CalendarWidget, useCalendar, type CalendarEvent } from '@/components/widgets/CalendarWidget';

const DT = "yyyy-MM-dd'T'HH:mm";

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { freieTermine, buchungen, freieTermineMap } = data;
  const clock = useClock();
  const cal = useCalendar({ initialView: 'week' });
  const [thera, setThera] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [art, setArt] = useState<string | null>(null);

  const confirmGo = (id: string) => flowActionFor('buchungen', 'buchungsstatus', id, 'bestaetigt');
  const declineGo = (id: string) => flowActionFor('buchungen', 'buchungsstatus', id, 'abgesagt');

  const crud = useEntityCrud(data, {
    footer: (top) => {
      if (top.type !== 'buchungen') return undefined;
      if (lookupKey(top.record.fields.buchungsstatus) !== 'angefragt') return undefined;
      const ok = confirmGo(top.record.record_id);
      const no = declineGo(top.record.record_id);
      if (!ok && !no) return undefined;
      return (
        <div className="flex flex-wrap gap-2">
          {ok && <Button onClick={ok} className="flex-1"><IconCheck size={16} className="shrink-0" />{tx('Bestätigen')}</Button>}
          {no && <Button variant="outline" onClick={no} className="flex-1"><IconX size={16} className="shrink-0" />{tx('Absagen')}</Button>}
        </div>
      );
    },
  });

  const therapeutinnen = LOOKUP_OPTIONS['freie_termine']?.therapeutin ?? [];
  const behandlungen = LOOKUP_OPTIONS['freie_termine']?.behandlungsart ?? [];

  const terminOf = (b: Buchungen): FreieTermine | undefined => {
    const id = extractRecordId(b.fields.termin);
    return id ? freieTermineMap.get(id) : undefined;
  };
  const durMin = (t: FreieTermine) => (lookupKey(t.fields.dauer) === 'minuten_60' ? 60 : 30);
  const nameOf = (b: Buchungen) => `${b.fields.vorname ?? ''} ${b.fields.nachname ?? ''}`.trim() || tx('Ohne Namen');
  const startOf = (t?: FreieTermine) => (t?.fields.termin_beginn ? parseISO(t.fields.termin_beginn) : null);

  const aktive = useMemo(
    () => buchungen.filter(b => lookupKey(b.fields.buchungsstatus) !== 'abgesagt'),
    [buchungen],
  );
  const angefragt = useMemo(
    () => buchungen
      .filter(b => lookupKey(b.fields.buchungsstatus) === 'angefragt' || !b.fields.buchungsstatus)
      .sort((a, b) => (startOf(terminOf(a))?.getTime() ?? 0) - (startOf(terminOf(b))?.getTime() ?? 0)),
    [buchungen, freieTermineMap],
  );
  const bookedIds = useMemo(() => new Set(aktive.map(b => extractRecordId(b.fields.termin))), [aktive]);

  const freiZukunft = useMemo(
    () => freieTermine
      .filter(t => lookupKey(t.fields.status) === 'frei' && !bookedIds.has(t.record_id)
        && t.fields.termin_beginn && isAfter(parseISO(t.fields.termin_beginn), clock))
      .sort((a, b) => a.fields.termin_beginn!.localeCompare(b.fields.termin_beginn!)),
    [freieTermine, bookedIds, clock],
  );

  const heute = aktive.filter(b => { const s = startOf(terminOf(b)); return s && isSameDay(s, clock); });
  const woche = aktive.filter(b => {
    const s = startOf(terminOf(b));
    return s && isWithinInterval(s, { start: startOfWeek(clock, { weekStartsOn: 1 }), end: endOfWeek(clock, { weekStartsOn: 1 }) });
  });

  const events = useMemo<CalendarEvent[]>(() => {
    const out: CalendarEvent[] = [];
    for (const b of aktive) {
      const t = terminOf(b);
      const s = startOf(t);
      if (!t || !s) continue;
      if (thera && lookupKey(t.fields.therapeutin) !== thera) continue;
      const open = lookupKey(b.fields.buchungsstatus) !== 'bestaetigt';
      if (onlyOpen && !open) continue;
      out.push({
        id: `buchung:${b.record_id}`,
        start: format(s, DT),
        end: format(addMinutes(s, durMin(t)), DT),
        title: nameOf(b),
        subtitle: `${t.fields.therapeutin?.label ?? ''} · ${t.fields.behandlungsart?.label ?? ''}`,
        tone: open ? 'warning' : 'primary',
      });
    }
    if (!onlyOpen) {
      for (const t of freiZukunft) {
        if (thera && lookupKey(t.fields.therapeutin) !== thera) continue;
        const s = parseISO(t.fields.termin_beginn!);
        out.push({
          id: `termin:${t.record_id}`,
          start: format(s, DT),
          end: format(addMinutes(s, durMin(t)), DT),
          title: tx('Frei'),
          subtitle: `${t.fields.therapeutin?.label ?? ''} · ${t.fields.behandlungsart?.label ?? ''}`,
          tone: 'success',
        });
      }
    }
    return out;
  }, [aktive, freiZukunft, thera, onlyOpen, freieTermineMap]);

  const slotsFiltered = freiZukunft.filter(t =>
    (!art || lookupKey(t.fields.behandlungsart) === art) && (!thera || lookupKey(t.fields.therapeutin) === thera));
  const slotGroups = useMemo(() => {
    const m = new Map<string, FreieTermine[]>();
    for (const t of slotsFiltered.slice(0, 40)) {
      const k = t.fields.termin_beginn!.slice(0, 10);
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return [...m.entries()].slice(0, 5);
  }, [slotsFiltered]);

  const nextOpen = angefragt[0];
  const nextTermin = nextOpen ? terminOf(nextOpen) : undefined;
  const nextStart = startOf(nextTermin);

  const when = (s: Date | null) => (s ? format(s, 'EEE dd.MM. HH:mm', { locale: dateFnsLocale() }) : '');
  const fmtDay = (k: string) => format(parseISO(k), 'EEEE, dd.MM.', { locale: dateFnsLocale() });

  const context = angefragt.length > 0
    ? tx`${namen(angefragt.map(b => b.fields.vorname ?? ''))} wartet auf deine Bestätigung — ${countOf('buchungen', angefragt.length, appLabel('buchungen'))} angefragt.`
    : heute.length > 0
      ? tx`Heute kommen ${namen(heute.map(b => b.fields.vorname ?? ''))}.`
      : freiZukunft.length > 0
        ? tx`Heute ist nichts zu bestätigen — ${countOf('freie_termine', freiZukunft.length, appLabel('freie_termine'))} noch buchbar.`
        : tx`Alles ruhig — lege neue freie Termine für die kommende Woche an.`;

  const openBooking = (id: string) => {
    const b = buchungen.find(x => x.record_id === id);
    if (b) crud.buchungen.openDetail(b);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        {crud.freieTermine.canWrite && (
          <Button onClick={() => crud.freieTermine.openCreate({ status: 'frei', dauer: 'minuten_30' })}>
            <IconCalendarPlus size={16} className="shrink-0" />{tx('Freien Termin anlegen')}
          </Button>
        )}
      </div>

      <DashboardGrid
        variant="split"
        kpis={
          <StatCardRow>
            <StatCard
              title={tx('Zu bestätigen')}
              value={angefragt.length}
              description={angefragt.length > 0 ? tx('Nur diese im Kalender zeigen') : tx('Alles beantwortet')}
              icon={<IconCheck size={18} className="text-muted-foreground" />}
              tone={angefragt.length > 0 ? 'warning' : 'default'}
              onClick={() => setOnlyOpen(v => !v)}
              active={onlyOpen}
            />
            <StatCard
              title={tx('Heute')}
              value={heute.length}
              description={heute.length > 0 ? tx`Woche: ${woche.length} Termine` : tx`Diese Woche ${woche.length} gebucht`}
              icon={<IconCalendarEvent size={18} className="text-muted-foreground" />}
              onClick={() => { cal.setView('day'); cal.setCursor(clock); }}
              active={cal.view === 'day' && isSameDay(cal.cursor, clock)}
            />
            <StatCard
              title={tx('Noch frei')}
              value={freiZukunft.length}
              description={freiZukunft[0] ? tx`Nächster: ${when(parseISO(freiZukunft[0].fields.termin_beginn!))}` : tx('Keine freien Termine mehr')}
              icon={<IconClock size={18} className="text-muted-foreground" />}
              tone={freiZukunft.length === 0 ? 'warning' : 'default'}
            />
          </StatCardRow>
        }
        primary={
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Therapeutin')}>
              <Button size="sm" variant={thera === null ? 'default' : 'outline'} onClick={() => setThera(null)}>{tx('Alle Therapeutinnen')}</Button>
              {therapeutinnen.map(o => (
                <Button key={o.key} size="sm" variant={thera === o.key ? 'default' : 'outline'}
                  onClick={() => setThera(t => (t === o.key ? null : o.key))}>{o.label}</Button>
              ))}
            </div>
            <CalendarWidget
              events={events}
              view={cal.view}
              referenceDate={cal.cursor}
              locale={dateFnsLocale()}
              onViewChange={cal.setView}
              onCursorChange={cal.setCursor}
              weekDays={5}
              onEventClick={ev => {
                const [kind, id] = ev.id.split(':');
                if (kind === 'buchung') openBooking(id);
                else { const t = freieTermineMap.get(id); if (t) crud.freieTermine.openDetail(t); }
              }}
              onEmptyClick={crud.freieTermine.canWrite ? (date) => crud.freieTermine.openCreate({
                termin_beginn: format(date, DT), status: 'frei', dauer: 'minuten_30',
                ...(thera ? { therapeutin: thera } : {}),
              }) : undefined}
            />
          </div>
        }
        aside={
          <>
            <WorkList
              title={tx('Angefragte Buchungen')}
              items={angefragt.map(b => {
                const t = terminOf(b);
                const go = confirmGo(b.record_id);
                return {
                  id: b.record_id,
                  title: nameOf(b),
                  secondLine: (
                    <>
                      <span className="font-medium text-amber-600">{tx('Angefragt')}</span>
                      <span className="text-muted-foreground"> · {when(startOf(t))} · {t?.fields.therapeutin?.label ?? ''}</span>
                    </>
                  ),
                  action: go ? { label: tx('✓ Bestätigen'), onClick: go } : undefined,
                };
              })}
              max={5}
              onItemClick={openBooking}
              empty={{ text: nextStart ? tx`Nichts offen — nächster Termin ${when(nextStart)}` : tx('Nichts offen — alle Anfragen sind beantwortet.') }}
            />
            <div className="rounded-xl border bg-card overflow-hidden">
              <div className="p-4 pb-2 space-y-2">
                <h3 className="font-semibold">{tx('Termin buchen')}</h3>
                <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Behandlungsart')}>
                  {behandlungen.map(o => (
                    <Button key={o.key} size="sm" variant={art === o.key ? 'default' : 'outline'}
                      onClick={() => setArt(a => (a === o.key ? null : o.key))}>{o.label}</Button>
                  ))}
                </div>
              </div>
              <div className="px-4 pb-4 space-y-3">
                {slotGroups.length === 0 && (
                  <p className="text-sm text-muted-foreground">{tx('Keine passenden freien Termine in den kommenden Tagen.')}</p>
                )}
                {slotGroups.map(([day, list]) => (
                  <div key={day}>
                    <div className="text-xs font-medium text-muted-foreground mb-1">{fmtDay(day)}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {list.map(t => (
                        <button
                          key={t.record_id}
                          type="button"
                          onClick={() => crud.freieTermine.openDetail(t)}
                          className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs text-emerald-800 hover:bg-emerald-100 min-w-0 max-w-full"
                        >
                          <span className="font-medium">{format(parseISO(t.fields.termin_beginn!), 'HH:mm')}</span>
                          <span className="truncate"> · {t.fields.therapeutin?.label}{!art ? ` · ${t.fields.behandlungsart?.label ?? ''}` : ''}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
