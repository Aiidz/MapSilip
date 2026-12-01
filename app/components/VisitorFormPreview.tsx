'use client';

import { useState, type FormEvent } from 'react';
import { CalendarDateInput } from './CalendarDateInput';
import { ResponsiveOverlay } from './ResponsiveOverlay';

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
    const arrival = String(fields.arrival_time ?? '');
    const departure = String(fields.departure_time ?? '');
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
      if (!response.ok) throw new Error();
      form.reset();
      setRequestKey(crypto.randomUUID());
      onSaved?.();
      onClose();
    } catch {
      setMessage('The visit could not be saved. Check the details and try again.');
    } finally {
      setBusy(false);
    }
  }

  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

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
              onValueChange={setVisitDate}
              min={todayStr}
              required
            />
          </label>

          <div className="tenant-form-row">
            <label htmlFor="arrival">
              <span>Planned arrival</span>
              <input id="arrival" name="arrival_time" type="time" required onChange={event => setTimeWarning(event.target.value && (event.target.value < '09:00' || event.target.value >= '22:00') ? 'This time is unavailable. Visitors are allowed from 9:00 AM to 10:00 PM.' : '')} />
            </label>
            <label htmlFor="departure">
              <span>Planned departure</span>
              <input id="departure" name="departure_time" type="time" required onChange={event => setTimeWarning(event.target.value && (event.target.value <= '09:00' || event.target.value > '22:00') ? 'This time is unavailable. Visitors are allowed from 9:00 AM to 10:00 PM.' : '')} />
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
