'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDateInput } from './CalendarDateInput';
import { ResponsiveOverlay } from './ResponsiveOverlay';

function manilaClock(now: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minute: Number(get('hour')) * 60 + Number(get('minute')) };
}

const timeValue = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const timeLabel = (minute: number) => `${Math.floor(minute / 60) % 12 || 12}:${String(minute % 60).padStart(2, '0')} ${minute < 720 ? 'AM' : 'PM'}`;

export function VisitorFormPreview({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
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
  const tomorrow = new Date(`${clock.date}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const minimumDate = clock.minute >= 21 * 60 + 59 ? tomorrow.toISOString().slice(0, 10) : clock.date;
  const firstArrival = visitDate === clock.date ? Math.max(540, clock.minute + 1) : 540;
  const arrivalOptions = Array.from({ length: 780 }, (_, index) => index + 540);
  const departureOptions = Array.from({ length: 780 }, (_, index) => index + 541);
  useEffect(() => {
    if (open && visitDate < minimumDate) {
      const timer = window.setTimeout(() => {
        setVisitDate(minimumDate);
        setArrival('');
        setDeparture('');
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [open, visitDate, minimumDate]);

  function close() {
    setMessage('');
    setTimeWarning('');
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries());
    const actualClock = manilaClock(new Date());
    if (visitDate < actualClock.date || (visitDate === actualClock.date && arrival <= timeValue(actualClock.minute))) {
      setTimeWarning('Choose a future arrival time in Manila time.');
      setNow(new Date());
      return;
    }
    if (arrival < '09:00' || arrival >= '22:00' || departure <= '09:00' || departure > '22:00') {
      setTimeWarning('This time is unavailable. Visitors are allowed from 9:00 AM to 10:00 PM.');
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
          <label htmlFor="visitor-name">
            <span>Visitor name</span>
            <input
              id="visitor-name"
              name="visitor_name"
              type="text"
              minLength={2}
              maxLength={120}
              placeholder="Full name of visitor"
              required
            />
          </label>

          <label>
            <span>Visit date</span>
            <CalendarDateInput
              name="visit_on"
              value={visitDate}
              onValueChange={date => { setVisitDate(date); setArrival(''); setDeparture(''); setTimeWarning(''); }}
              min={minimumDate}
              readOnly
              required
            />
          </label>

          <div className="tenant-form-row">
            <label htmlFor="arrival">
              <span>Planned arrival</span>
              <select id="arrival" name="arrival_time" required value={arrival} onChange={event => { setArrival(event.target.value); setDeparture(''); setTimeWarning(''); }}>
                <option value="">Select arrival time</option>
                {arrivalOptions.map(minute => <option key={minute} value={timeValue(minute)} disabled={visitDate < minimumDate || minute < firstArrival}>{timeLabel(minute)}</option>)}
              </select>
            </label>
            <label htmlFor="departure">
              <span>Planned departure</span>
              <select id="departure" name="departure_time" required value={departure} disabled={!arrival} onChange={event => { setDeparture(event.target.value); setTimeWarning(''); }}>
                <option value="">Select departure time</option>
                {departureOptions.map(minute => <option key={minute} value={timeValue(minute)} disabled={timeValue(minute) <= arrival}>{timeLabel(minute)}</option>)}
              </select>
            </label>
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
