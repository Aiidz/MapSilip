'use client';

import { isVisitDay, timeMinutes, type VisitPolicy } from '../lib/dorm-rules';

import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { Icon } from './Icon';
import { CalendarDateInput } from './CalendarDateInput';
import { ResponsiveOverlay } from './ResponsiveOverlay';

function manilaClock(now: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minute: Number(get('hour')) * 60 + Number(get('minute')) };
}

const timeValue = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const timeLabel = (minute: number) => `${Math.floor(minute / 60) % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${minute < 720 ? 'AM' : 'PM'}`;

function VisitTimePicker({ label, name, value, min, max, disabled, onChange }: {
  label: string; name: string; value: string; min: number; max: number;
  disabled?: boolean; onChange: (value: string) => void;
}) {
  const popup = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState(false);
  const [typedHour, setTypedHour] = useState('');
  const [step, setStep] = useState<'hour' | 'minute'>('hour');
  const [draft, setDraft] = useState('');
  const [hours, minutes] = draft.split(':').map(Number);
  const pm = hours >= 12;
  const dialAngle = step === 'hour' ? (hours || 0) * 30 : (minutes || 0) * 6;
  const valid = (!typed || (Number(typedHour) >= 1 && Number(typedHour) <= 12)) && /^\d{2}:\d{2}$/.test(draft) && hours < 24 && minutes < 60 && hours * 60 + minutes >= min && hours * 60 + minutes <= max;
  function moveHand(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const dial = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - (dial.left + dial.width / 2);
    const y = event.clientY - (dial.top + dial.height / 2);
    if (Math.hypot(x, y) < 12) return;
    const angle = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
    const tick = Math.round(angle / (Math.PI / 6)) % 12;
    const hourStart = (tick + (pm ? 12 : 0)) * 60;
    if (step === 'hour') {
      if (hourStart <= max && hourStart + 59 >= min) {
        setDraft(timeValue(Math.min(max, Math.max(min, hourStart + (minutes || 0)))));
      }
    } else {
      const next = hours * 60 + tick * 5;
      if (next >= min && next <= max) setDraft(timeValue(next));
    }
  }

  return <div className="visit-time-picker">
    <span>{label}</span>
    <input type="hidden" name={name} value={value} />
    <button type="button" className="button button--secondary" disabled={disabled || min > max} aria-haspopup="dialog" aria-label={`Choose ${label.toLowerCase()}`}
      onClick={() => { const initial = value || timeValue(min); setDraft(initial); setTypedHour(String(Number(initial.slice(0, 2)) % 12 || 12).padStart(2, '0')); setStep('hour'); popup.current?.showModal(); }}>
      {value ? timeLabel(Number(value.slice(0, 2)) * 60 + Number(value.slice(3))) : 'Select time'}
    </button>
    <dialog ref={popup} className="visit-time-picker__popup" aria-label={label}>
      <div className="visit-time-picker__panel">
      <strong>{label}</strong>
      <div className="visit-time-picker__digits">
        {typed ? <input type="text" inputMode="numeric" maxLength={2} aria-label="Hour" value={typedHour}
          onChange={event => {
            const hour = event.target.value.replace(/\D/g, '');
            setTypedHour(hour);
            if (Number(hour) >= 1 && Number(hour) <= 12) {
              setDraft(`${String(Number(hour) % 12 + (pm ? 12 : 0)).padStart(2, '0')}:${draft.split(':')[1] ?? ''}`);
            }
          }} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
          : <button type="button" aria-label="Select hour" aria-pressed={step === 'hour'} onClick={() => setStep('hour')}>{String(hours % 12 || 12).padStart(2, '0')}</button>}
        <span aria-hidden="true">:</span>
        {typed ? <input type="text" inputMode="numeric" maxLength={2} aria-label="Minute" value={draft.split(':')[1] ?? ''}
          onChange={event => setDraft(`${draft.split(':')[0]}:${event.target.value.replace(/\D/g, '')}`)}
          onBlur={() => setDraft(current => {
            const [hour, minute] = current.split(':');
            return `${hour}:${minute ? minute.padStart(2, '0') : ''}`;
          })} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
          : <button type="button" aria-label="Select minute" aria-pressed={step === 'minute'} onClick={() => setStep('minute')}>{String(minutes || 0).padStart(2, '0')}</button>}
          <div>{[false, true].map(period => {
            const start = period ? 720 : 0;
            const earliest = Math.max(min, start);
            const latest = Math.min(max, start + 719);
            const target = ((hours || 0) % 12) * 60 + start + (minutes || 0);
            return <button type="button" key={String(period)} aria-pressed={pm === period}
              disabled={earliest > latest}
              onClick={() => {
                if (typed) {
                  setDraft(`${String((hours || 0) % 12 + (period ? 12 : 0)).padStart(2, '0')}:${draft.split(':')[1] ?? ''}`);
                } else setDraft(timeValue(Math.min(latest, Math.max(earliest, target))));
              }}>{period ? 'PM' : 'AM'}</button>;
          })}</div>
        </div>
        {!typed && <div className="visit-time-picker__dial" aria-label={step === 'hour' ? 'Hours' : 'Minutes'}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0 ||
                !(event.target as Element).closest('.visit-time-picker__handle, button[aria-pressed="true"]')) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={moveHand}
          onPointerUp={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId) && step === 'hour') setStep('minute');
          }}>
          <span className="visit-time-picker__hand" aria-hidden="true" style={{ transform: `rotate(${dialAngle}deg)` }}>
            <span className="visit-time-picker__handle" data-between-ticks={step === 'minute' && minutes % 5 !== 0} />
          </span>
          {Array.from({ length: 12 }, (_, index) => {
            const angle = index * Math.PI / 6;
            const selected = step === 'hour' ? hours % 12 === index : minutes === index * 5;
            const hourStart = (index + (pm ? 12 : 0)) * 60;
            const minuteValue = (hours || 0) * 60 + index * 5;
            const unavailable = step === 'hour' ? hourStart + 59 < min || hourStart > max : minuteValue < min || minuteValue > max;
            return <button type="button" key={index} aria-pressed={selected} disabled={unavailable}
              style={{ left: `${50 + Math.sin(angle) * 38}%`, top: `${50 - Math.cos(angle) * 38}%` }}
              onClick={() => {
                setDraft(timeValue(step === 'hour' ? Math.min(max, Math.max(min, hourStart + (minutes || 0))) : minuteValue));
                if (step === 'hour') setStep('minute');
              }}>{step === 'hour' ? index || 12 : String(index * 5).padStart(2, '0')}</button>;
          })}
        </div>}
      {!valid && <small>Choose a time from {timeLabel(min)} to {timeLabel(max)}.</small>}
      <div className="visit-time-picker__actions">
        <button type="button" className="button button--secondary" aria-label={typed ? 'Use clock' : 'Type time'} title={typed ? 'Use clock' : 'Type time'}
          onClick={() => { if (typed && !valid) setDraft(timeValue(min)); if (!typed) setTypedHour(String(hours % 12 || 12).padStart(2, '0')); setTyped(!typed); }}>{typed ? <Icon name="clock" /> : <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M6 9h2m3 0h2m3 0h2M6 13h2m3 0h2m3 0h2m-10 3h8" /></svg>}</button>
        <button type="button" className="button button--secondary" onClick={() => popup.current?.close()}>Cancel</button>
        <button type="button" className="button button--primary" disabled={!valid} onClick={() => { onChange(draft); popup.current?.close(); }}>OK</button>
      </div>
      </div>
    </dialog>
  </div>;
}

export function VisitorFormPreview({
  open,
  onClose,
  onSaved,
  policy,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  policy: VisitPolicy;
}) {
  const [visitorFields, setVisitorFields] = useState([0]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [timeWarning, setTimeWarning] = useState('');
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [visitDate, setVisitDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }));
  const [now, setNow] = useState(() => new Date());
  const [arrival, setArrival] = useState('');
  const [departure, setDeparture] = useState('');
  useEffect(() => {
    if (!open) return;
    const refresh = window.setTimeout(() => setNow(new Date()), 0);
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => { window.clearTimeout(refresh); window.clearInterval(timer); };
  }, [open]);
  const clock = manilaClock(now);
  const firstDay = new Date(`${clock.date}T00:00:00Z`);
  const opens = timeMinutes(policy.opens);
  const closes = timeMinutes(policy.closes);
  if (clock.minute >= closes - 1) firstDay.setUTCDate(firstDay.getUTCDate() + 1);
  while (!isVisitDay(firstDay.toISOString().slice(0, 10), policy)) firstDay.setUTCDate(firstDay.getUTCDate() + 1);
  const minimumDate = firstDay.toISOString().slice(0, 10);
  const validDate = visitDate >= minimumDate && isVisitDay(visitDate, policy);
  const firstArrival = visitDate === clock.date ? Math.max(opens, clock.minute + 1) : opens;
  useEffect(() => {
    if (open && !validDate) {
      const timer = window.setTimeout(() => {
        setVisitDate(minimumDate);
        setArrival('');
        setDeparture('');
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, validDate, minimumDate]);

  function close() {
    setMessage('');
    setTimeWarning('');
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const fields = Object.fromEntries(formData.entries());
    const names = formData.getAll('visitor_name').map(name => String(name).trim());
    const visitorName = names.join(' · ');
    if (names.some(name => name.length < 2 || name.includes('·')) || visitorName.length > 120) {
      setMessage('Enter each full name separately. The visitor list can be up to 120 characters including separators.');
      return;
    }
    fields.visitor_name = visitorName;
    if (!arrival || !departure) { setTimeWarning('Choose an arrival and departure time.'); return; }
    const actualClock = manilaClock(new Date());
    if (visitDate < actualClock.date || (visitDate === actualClock.date && arrival <= timeValue(actualClock.minute))) {
      setTimeWarning('Choose a future arrival time in Manila time.');
      setNow(new Date());
      return;
    }
    if (!isVisitDay(visitDate, policy) || arrival < policy.opens || arrival >= policy.closes || departure > policy.closes) {
      setTimeWarning('Choose an available date and times within visiting hours.');
      return;
    }
    if (departure <= arrival) {
      setTimeWarning('Departure must be after arrival.');
      return;
    }
    setTimeWarning('');
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'visit.create', data: { ...fields, request_key: requestKey } }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        if (result?.error === 'invalid_input') throw new Error('The visit details were rejected. Check the date, visitor name, and times, then try again.');
        if (result?.error === 'forbidden') throw new Error('Your account cannot schedule this visit. Contact the administrator.');
        throw new Error('The visit could not be saved. Try again.');
      }
      form.reset();
      setVisitorFields([0]);
      setArrival(''); setDeparture('');
      setRequestKey(crypto.randomUUID());
      onSaved?.();
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The visit could not be saved. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResponsiveOverlay open={open} onClose={close} title="Plan a visit" variant="dialog">
      <div className="tenant-form-panel tenant-form-panel--bare">
        <form aria-label="Planned visitor details" className="tenant-modal-form" onSubmit={submit}>
          <fieldset className="visit-guest-fields" disabled={busy}>
            <legend>Visitors</legend>
            {visitorFields.map((id, index) => <div className="visit-guest-field" key={id}>
              <label><span>Visitor {index + 1}</span>
                <input name="visitor_name" type="text" minLength={2} maxLength={120} placeholder="Full name" required />
              </label>
              {index > 0 && <button type="button" className="button button--secondary" aria-label={`Remove visitor ${index + 1}`}
                onClick={() => setVisitorFields(current => current.filter(field => field !== id))}>Remove</button>}
            </div>)}
            {visitorFields.length < 10 && <button type="button" className="button button--secondary"
              onClick={() => setVisitorFields(current => [...current, current.at(-1)! + 1])}>+ Add visitor</button>}
          </fieldset>

          <label>
            <span>Visit date</span>
            <CalendarDateInput
              name="visit_on"
              value={visitDate}
              onValueChange={date => { setVisitDate(date); setArrival(''); setDeparture(''); setTimeWarning(''); }}
              min={minimumDate}
              isDateAllowed={date => isVisitDay(date, policy)}
              readOnly
              required
            />
          </label>

          <div className="tenant-form-row">
            <VisitTimePicker key={visitDate} label="Planned arrival" name="arrival_time" value={arrival} min={firstArrival} max={closes - 1}
              disabled={!validDate || busy} onChange={value => { setArrival(value); setDeparture(''); setTimeWarning(''); }} />
            <VisitTimePicker key={`${visitDate}/${arrival}`} label="Planned departure" name="departure_time" value={departure}
              min={arrival ? timeMinutes(arrival) + 1 : opens + 1} max={closes}
              disabled={!validDate || !arrival || busy} onChange={value => { setDeparture(value); setTimeWarning(''); }} />
          </div>

          {timeWarning && <p role="alert">{timeWarning}</p>}

          <label htmlFor="visit-purpose">
            <span>Purpose</span>
            <input
              id="visit-purpose"
              name="purpose"
              type="text"
              maxLength={250}
              minLength={2}
              placeholder="e.g. Study session, family visit"
              required
            />
          </label>

          {message && <p role="alert">{message}</p>}

          <button className="button button--primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save planned visit'}
          </button>
        </form>
      </div>
    </ResponsiveOverlay>
  );
}
