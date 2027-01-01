/**
 * Fills a Google Calendar from the server in backend/cloudflare instead of from Google Drive.
 * A third file, CloudCalendar, in the Apps Script project. It uses the rules in Calendar.gs (dinners_ and events_) and changes nothing there.
 *
 * 1. cloudCalendarKey makes the key, keeps it in the script's properties and logs only its hash. The hash goes in the table `readers`.
 * 2. startCloudCalendar stops the timer that reads Drive, and runs this one every ten minutes. useDriveCalendar goes back.
 */
const CLOUD = { SITE: 'https://dinners.dinners-table.workers.dev' };

function cloudCalendarKey() {
  const hex = text => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  if (!props_().getProperty('CLOUD_KEY')) props_().setProperty('CLOUD_KEY', hex(Utilities.getUuid() + Utilities.getUuid()));
  console.log('hash: ' + hex(props_().getProperty('CLOUD_KEY')));
}

const cloudTimer_ = (name, on) => {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === name).forEach(t => ScriptApp.deleteTrigger(t));
  if (on) ScriptApp.newTrigger(name).timeBased().everyMinutes(10).create();
};
function startCloudCalendar() { cloudTimer_('updateCalendar', false); cloudTimer_('updateCloudCalendar', true); props_().deleteProperty('CLOUD_SEEN'); updateCloudCalendar(); }
function useDriveCalendar() { cloudTimer_('updateCloudCalendar', false); startCalendar(); }

function updateCloudCalendar() {
  const lock = LockService.getUserLock(); // not the script's lock, which the live site needs to save
  if (!lock.tryLock(1000)) return;
  try {
    const now = new Date(), today = isoDay_(now), seen = (props_().getProperty('CLOUD_SEEN') || '').split(' ');
    let got;
    try {
      const r = UrlFetchApp.fetch(CLOUD.SITE + '/calendar?seen=' + (seen[0] === today ? seen[1] : ''), { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + props_().getProperty('CLOUD_KEY') } });
      if (r.getResponseCode() !== 200) throw new Error('Answer ' + r.getResponseCode());
      got = JSON.parse(r.getContentText());
      if (got.error || !(got.same || (got.plan && got.recipes))) throw new Error(got.error || 'No plan in the answer');
    } catch (e) { // the calendar stays as it is. After a day without an answer Google sends an email about the failed run
      const since = Number(props_().getProperty('CLOUD_FAILS')) || now.getTime();
      props_().setProperty('CLOUD_FAILS', String(since));
      if (now.getTime() - since > 86400000) throw e;
      return console.warn('Skipped: ' + e.message);
    }
    props_().deleteProperty('CLOUD_FAILS');
    if (got.same) return;
    let want = [];
    if (calendarProp_(got.weeks, 'calendar') !== 'off') {
      const byName = {}; got.recipes.forEach(r => { byName[r.name.toLowerCase()] = r; });
      want = [].concat(...dinners_(got.plan, got.weeks, now).map(d => {
        const r = byName[d.name.toLowerCase()];
        return events_(d.date, r ? r.name : d.name, r ? r.text : null, got.weeks);
      })).filter(e => e.start > now);
    }
    putEvents_(want, now);
    props_().setProperty('CLOUD_SEEN', today + ' ' + got.rev);
  } finally { lock.releaseLock(); }
}
