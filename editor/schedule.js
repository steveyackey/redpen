// Pages that go online by themselves: a draft whose `publish_at` is a time ahead. src/schedule.blood has the same rules.

/** What redpen reads as an exact time: a date, a time, and its difference from UTC. */
const EXACT = /^(\d{4}-\d\d-\d\d)[Tt ]\s*(\d{1,2}):(\d\d)(?::(\d\d)(?:\.\d*)?)?\s*(Z|z|UTC|GMT|[+-]\d\d:?\d\d)$/;

/** Before this day, sites could have a `publish_at` of their own. It does nothing. */
const isOlder = (text) => /^\d{4}-\d\d-\d\d/.test(String(text).trim()) && String(text).trim().slice(0, 10) < '2026-12-31';

/** The moment in a `publish_at`, or null when it has no exact one. */
function momentOf(text) {
  const parts = EXACT.exec(String(text ?? '').trim());
  if (!parts || isOlder(text)) return null;
  const [, day, hour, minute, second = '00', zone] = parts;
  // JavaScript would take February 30 for March 2.
  if (Number(hour) > 23 || new Date(day + 'T00:00Z').getUTCDate() !== Number(day.slice(8))) return null;
  const at = new Date(day + 'T' + hour.padStart(2, '0') + ':' + minute + ':' + second + (/^[+-]/.test(zone) ? zone.slice(0, 3) + ':' + zone.slice(-2) : 'Z'));
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Whether a page is a draft, waits for its time, or is on the site, by its frontmatter. */
const stateOf = (fields) => !fields.draft ? 'Published' : fields.publish_at === undefined || fields.publish_at === null || fields.publish_at === '' || isOlder(fields.publish_at) ? 'Draft' : (momentOf(fields.publish_at)?.getTime() ?? Infinity) <= Date.now() ? 'Published' : 'Scheduled';
/** The same for a page that the server lists. */
const waits = (doc) => !!doc?.draft && !!doc.publish_at && Date.parse(doc.publish_at) > Date.now();

const pad = (number) => String(number).padStart(2, '0');
/** What a field for a date and a time holds, in the time of this computer. */
const localTime = (at) => at.getFullYear() + '-' + pad(at.getMonth() + 1) + '-' + pad(at.getDate()) + 'T' + pad(at.getHours()) + ':' + pad(at.getMinutes());
/** The time as it goes into the file. The difference from UTC is the one of that day, so summer time is right. */
function writtenTime(at) {
  const ahead = -at.getTimezoneOffset();
  return localTime(at).replace('T', ' ') + ' ' + (ahead < 0 ? '-' : '+') + pad(Math.floor(Math.abs(ahead) / 60)) + ':' + pad(Math.abs(ahead) % 60);
}
const inWords = (at) => new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', year: at.getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: 'numeric', minute: '2-digit' }).format(at);
const inShort = (at) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: at.getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: 'numeric', minute: '2-digit' }).format(at);

/** Tomorrow at nine, to start from. */
function firstTime() {
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(9, 0, 0, 0);
  return at;
}

/** When the open page goes online, and what else has to be done for it. */
function scheduleField(fields) {
  const at = momentOf(fields.publish_at);
  const note = h('small', { role: 'status' });
  const say = (chosen) => {
    note.classList.toggle('needs', !chosen || chosen <= new Date());
    note.textContent = !chosen ? 'This is not a time that redpen can read, so the page stays a draft. Choose one here' : chosen <= new Date() ? 'Choose a time that is still ahead' : 'Goes online ' + inWords(chosen) + ', your time' + (online.on ? '. Choose Publish now, once' : '');
  };
  say(at);
  const choose = ({ target }) => {
    const chosen = /^[12]\d{3}-/.test(target.value) ? new Date(target.value) : null;
    if (chosen && chosen > new Date()) app.set('publish_at', writtenTime(chosen));
    if (chosen) say(chosen);
  };
  const field = labelled('Goes online', h('input', { type: 'datetime-local', required: true, min: localTime(new Date()), value: at ? localTime(at) : '', oninput: choose, onchange: choose }), note);
  // The first one on a site: nothing goes online without somebody who builds the site then.
  if (app.site.docs.some((doc) => doc.publish_at && doc.path !== app.doc.path)) return field;
  return h('div', {}, field, h('p', { className: 'muted' }, 'The site needs a timer for this. ', h('a', { href: 'https://use-redpen.dev/docs/guides/scheduling/', target: '_blank', rel: 'noopener' }, 'Set it up once'), '.'));
}
