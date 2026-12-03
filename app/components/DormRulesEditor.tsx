'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { contactLabels, postedOwnerContact, ruleTopics, visitDays, type DormRules } from '../lib/dorm-rules';
import { saveDormRules } from '../management/settings/dorm-rules-action';
import { DormGuide } from './DormGuide';
import { Icon } from './Icon';
import { visitTime } from '../lib/visit-schedule';

const sections = [
  { id: 'visiting', label: 'Visiting', title: 'Visiting schedule', icon: 'calendar' },
  { id: 'contacts', label: 'Contacts', title: 'Emergency contacts', icon: 'shield' },
  { id: 'notes', label: 'House notes', title: 'House notes', icon: 'fileSearch' },
] as const;

export function DormRulesEditor({ rules, available }: { rules: DormRules; available: boolean }) {
  const [message, setMessage] = useState('');
  const [pending, startPublishing] = useTransition();
  const [active, setActive] = useState<typeof sections[number]['id']>('visiting');
  const [preview, setPreview] = useState<DormRules | null>(null);

  const days = visitDays.filter((_, index) => rules.days.includes(index + 1));
  const contactCount = contactLabels.filter(label => rules.contacts[label]).length;

  return <div className="rules-settings-workspace">
    <section className="finance-statement" aria-label="Visiting schedule summary">
      <div className="finance-statement__main">
        <p>{available ? 'Published visiting hours' : 'Standard visiting hours'}</p>
        <h3>{visitTime(rules.opens)} – {visitTime(rules.closes)}</h3>
        <small>{days.length === 7 ? 'Every day' : days.map(day => day.slice(0, 3)).join(', ')} · Manila time</small>
      </div>
      <dl className="finance-statement__figures">
        <div><dt>Visiting days</dt><dd>{days.length}</dd></div>
        <div><dt>Closure dates</dt><dd>{rules.closed.length}</dd></div>
        <div><dt>Emergency numbers</dt><dd>{contactCount} of {contactLabels.length}</dd></div>
      </dl>
    </section>
    <form className="dorm-editor" noValidate onSubmit={event => {
    event.preventDefault();
    if (!available || pending) return;
    const form = new FormData(event.currentTarget);
    if (!form.get('opens') || !form.get('closes')) {
      setPreview(null);
      setActive('visiting');
      setMessage('Enter both opening and closing times.');
      return;
    }
    setMessage('');
    startPublishing(async () => {
      try {
        setMessage(await saveDormRules(form));
        setPreview(null);
      } catch {
        setMessage('The guide could not be published. Try again.');
      }
    });
  }}>
    <div className="room-tabs payment-view-switch dorm-editor__switch" role="group" aria-label="Guide sections">
      {sections.map(({ id, label, icon }) => <button key={id} type="button"
        className={!preview && active === id ? 'is-active' : ''} aria-pressed={!preview && active === id}
        aria-controls={`rules-editor-${id}`} onClick={() => { setActive(id); setPreview(null); }}>
        <Icon name={icon} />{label}
      </button>)}
    </div>

    {sections.map(({ id, title }) => <section key={id} className="finance-ledger dorm-editor__panel"
      id={`rules-editor-${id}`} aria-labelledby={`rules-title-${id}`} hidden={Boolean(preview) || active !== id}>
      <header className="finance-ledger__header">
        <h3 id={`rules-title-${id}`}>{title}</h3>
        {id === 'visiting' && <span>Manila time</span>}
      </header>
      {id === 'visiting' && <div className="dorm-editor__fields">
        <div className="dorm-editor__times">
          <label>Opening time<input type="time" name="opens" defaultValue={rules.opens} required /></label>
          <label>Closing time<input type="time" name="closes" defaultValue={rules.closes} required /></label>
        </div>
        <fieldset>
          <legend>Visiting days</legend>
          <div className="dorm-editor__days">
            {visitDays.map((day, index) => <label key={day}>
              <input type="checkbox" name="day" value={index + 1} defaultChecked={rules.days.includes(index + 1)} />
              <abbr title={day} aria-hidden="true">{day.slice(0, 3)}</abbr>
              <span className="sr-only">{day}</span>
            </label>)}
          </div>
        </fieldset>
        <label>Closed dates
          <textarea name="closed" rows={3} defaultValue={rules.closed.join('\n')} placeholder="YYYY-MM-DD, one date per line" />
        </label>
      </div>}
      {id === 'contacts' && <div className="dorm-editor__fields">
        <p>Confirm each number and its area code before publishing. Blank entries stay hidden from tenants.</p>
        {contactLabels.map(label => <label className="dorm-editor__row" key={label}>{label}
          <input type="tel" name={label} maxLength={30} defaultValue={rules.contacts[label]} />
        </label>)}
        <div className="dorm-editor__owner">
          <div><strong>Owner contact</strong><span>{rules.owner?.phone || `${postedOwnerContact.phone} (posted fallback)`}</span></div>
          <Link href="/management/settings?section=profile">Edit in Profile</Link>
        </div>
      </div>}
      {id === 'notes' && <div className="dorm-editor__fields">
        <p>House notes appear alongside MapSilip’s instructions for each topic.</p>
        {ruleTopics.map(({ id: topic, title: label }) => <label className="dorm-editor__row" key={topic}>{label}
          <textarea name={topic} rows={2} maxLength={500} defaultValue={rules.notes[topic]} />
        </label>)}
      </div>}
    </section>)}

    <div className="dorm-editor__footer">
    {!available && <p role="status">Publishing is unavailable. You can still preview this draft.</p>}
    {message && <p role="status">{message}</p>}
    <div className="dorm-editor__actions">
      <button type="button" className="button button--secondary" onClick={event => {
        if (preview) { setPreview(null); return; }
        if (!event.currentTarget.form) return;
        const form = new FormData(event.currentTarget.form);
        const field = (name: string) => String(form.get(name) ?? '').trim();
        setPreview({ ...rules, opens: field('opens') || rules.opens, closes: field('closes') || rules.closes,
          days: form.getAll('day').map(Number), closed: field('closed').split(/[\s,]+/).filter(Boolean),
          contacts: Object.fromEntries(contactLabels.map(label => [label, field(label)])),
          notes: Object.fromEntries(ruleTopics.map(({ id }) => [id, field(id)])) });
      }}>{preview ? 'Close preview' : 'Preview guide'}</button>
      <button className="button button--primary" disabled={!available || pending}>{pending ? 'Publishing…' : 'Publish guide'}</button>
    </div>
    </div>
    {preview && <section className="dorm-editor__preview" aria-label="Tenant guide preview">
      <h3>Tenant guide preview</h3><DormGuide rules={preview} preview />
    </section>}
    </form>
  </div>;
}
