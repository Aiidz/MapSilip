import Link from 'next/link';
import { contactLabels, dialNumber, postedOwnerContact, ruleTopics, visitDays, type DormRules } from '../lib/dorm-rules';
import { visitTime } from '../lib/visit-schedule';
import { Icon } from './Icon';

export function DormGuide({ rules, preview = false }: { rules: DormRules; preview?: boolean }) {
  const contacts = contactLabels.flatMap(label => {
    const phone = rules.contacts[label];
    const number = dialNumber(phone ?? '');
    return number ? [{ label, phone, number }] : [];
  });
  const owner = rules.owner && dialNumber(rules.owner.phone) ? rules.owner : postedOwnerContact;
  const ownerLines = [
    { label: 'Primary number', phone: owner.phone, action: 'Call owner' },
    { label: 'Landline', phone: postedOwnerContact.landline, action: 'Call landline' },
  ].filter((line, index, lines) => index === 0 || dialNumber(line.phone) !== dialNumber(lines[0].phone));
  return <div className="dorm-guide">
    <section className="dorm-guide__hero" aria-labelledby="dorm-guide-hours">
      <Icon name="calendar" />
      <div><h2 id="dorm-guide-hours">Visiting hours</h2>
        <p className="dorm-guide__hours">{visitTime(rules.opens)} – {visitTime(rules.closes)}</p>
        <p>{rules.days.length === 7 ? 'Every day' : visitDays.filter((_, index) => rules.days.includes(index + 1)).join(', ') || 'No days selected'} · Manila time</p>
      </div>
      {!preview && <Link className="button button--primary" href="/tenant/visitors?plan=1">Plan a visit</Link>}
      {rules.closed.length > 0 && <details>
        <summary>Visitor closure dates</summary>
        <ul>{rules.closed.map(date => <li key={date}>{date}</li>)}</ul>
      </details>}
    </section>
    <div className="dorm-guide__contacts">
      <section className="dorm-guide__card dorm-guide__contact-panel dorm-guide__contact-panel--emergency">
        <h2><Icon name="shield" /> Emergency contacts</h2>
        {contacts.length ? <ul>{contacts.map(({ label, phone, number }) => <li key={label}>
          <span><strong>{label}</strong><small>{phone}</small></span>
          {!preview && <a className="button button--secondary" href={`tel:${number}`} aria-label={`Call ${label}`}>Call</a>}
        </li>)}</ul> : <p>No local emergency numbers have been published yet.</p>}
      </section>
      <section className="dorm-guide__card dorm-guide__contact-panel">
        <h2><Icon name="users" /> Dorm inquiries</h2>
        <p>{owner.name || 'Dorm owner'}</p>
        <ul>{ownerLines.map(({ label, phone, action }) => <li key={label}>
          <span><strong>{label}</strong><small>{phone}</small></span>
          {!preview && <a className="button button--secondary" href={`tel:${dialNumber(phone)}`}>{action}</a>}
        </li>)}</ul>
      </section>
    </div>
    <div className="dorm-guide__topics" aria-label="Dorm guidelines">
      {ruleTopics.map(topic => <section className="dorm-guide__card" key={topic.id}>
        <h2><Icon name={topic.icon} /> {topic.title}</h2>
        <ul>{topic.items.map(item => <li key={item}>{item}</li>)}</ul>
        {rules.notes[topic.id] && <p className="dorm-guide__note">{rules.notes[topic.id]}</p>}
        {!preview && <Link className="dorm-guide__topic-link" href={topic.href}>{topic.action} →</Link>}
      </section>)}
    </div>
  </div>;
}
