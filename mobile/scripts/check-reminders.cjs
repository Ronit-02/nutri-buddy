const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { defaultReminderTimes, normalizeReminderTimes, reminderRequests, reconcileReminders, reminderPrefix } = require('../src/reminders.ts');
require.extensions['.jpg'] = (module, filename) => { module.exports = filename; };
const { normalizePreferences } = require('../src/storage/model.ts');
function fixture() {
  const scheduled = new Map(), calls = [];
  let allowed = true, failId;
  const adapter = {
    permission: async request => { calls.push(['permission', request]); return allowed; },
    list: async () => [...scheduled.keys()],
    schedule: async request => { calls.push(['schedule', request.id]); if (request.id === failId) throw new Error('OS failure'); scheduled.set(request.id, request); },
    cancel: async id => { calls.push(['cancel', id]); scheduled.delete(id); },
  };
  return { adapter, scheduled, calls, block: () => { allowed = false; }, fail: id => { failId = id; } };
}
const settings = { reminders: true, reminderTimes: defaultReminderTimes };
test('legacy preferences receive editable defaults; invalid and duplicate clock times are rejected', () => {
  assert.deepEqual(normalizePreferences({ reminders: true }).reminderTimes, defaultReminderTimes);
  for (const value of [{ breakfast: '24:00', lunch: '13:00', dinner: '20:00' }, { breakfast: '08:00', lunch: '08:00', dinner: '20:00' }, { breakfast: '8:00' }, []]) assert.throws(() => normalizeReminderTimes(value));
  assert.deepEqual(reminderRequests(settings).map(item => [item.hour, item.minute]), [[8, 0], [13, 0], [20, 0]]);
});
test('daily reminders reconcile without duplicates and only manage their own identifiers', async () => {
  const f = fixture(); f.scheduled.set('unrelated-notification', {}); f.scheduled.set('nutribuddy-test-reminder-v1', {});
  assert.equal(await reconcileReminders(f.adapter, settings), 'scheduled');
  assert.equal(f.calls.find(item => item[0] === 'permission')[1], false, 'Reopening must not prompt for permission');
  assert.equal(f.calls.filter(item => item[0] === 'schedule').length, 3);
  await reconcileReminders(f.adapter, settings);
  assert.equal(f.calls.filter(item => item[0] === 'schedule').length, 3);
  const changed = { ...settings, reminderTimes: { ...defaultReminderTimes, lunch: '13:30' } };
  await reconcileReminders(f.adapter, changed, true);
  assert.ok(f.scheduled.has(`${reminderPrefix}lunch-1330`)); assert.ok(!f.scheduled.has(`${reminderPrefix}lunch-1300`));
  assert.ok(f.scheduled.has('unrelated-notification')); assert.ok(f.scheduled.has('nutribuddy-test-reminder-v1'));
  assert.equal(await reconcileReminders(f.adapter, { ...changed, reminders: false }), 'off');
  assert.equal(f.scheduled.size, 2);
});
test('permission denial is explicit, and turning off never requires notification permission', async () => {
  const f = fixture(); f.block();
  assert.equal(await reconcileReminders(f.adapter, settings, true), 'blocked');
  assert.deepEqual(f.calls, [['permission', true]]); assert.equal(f.scheduled.size, 0);
  f.calls.length = 0; f.scheduled.set(`${reminderPrefix}old`, {});
  assert.equal(await reconcileReminders(f.adapter, { ...settings, reminders: false }), 'off');
  assert.deepEqual(f.calls, [['cancel', `${reminderPrefix}old`]]);
});
test('an OS scheduling failure rolls back new requests and retains the prior schedule for recovery', async () => {
  const f = fixture(); await reconcileReminders(f.adapter, settings);
  const before = [...f.scheduled.keys()].sort();
  const next = { reminders: true, reminderTimes: { breakfast: '08:30', lunch: '13:30', dinner: '20:30' } };
  f.fail(`${reminderPrefix}lunch-1330`);
  await assert.rejects(reconcileReminders(f.adapter, next), /OS failure/);
  assert.deepEqual([...f.scheduled.keys()].sort(), before);
  f.fail(undefined); await reconcileReminders(f.adapter, next);
  assert.deepEqual([...f.scheduled.keys()].sort(), reminderRequests(next).map(item => item.id).sort());
});
test('reopening after a timezone or daylight-saving offset change replaces stale wall-clock schedules', async () => {
  const f = fixture(); await reconcileReminders(f.adapter, settings, false, 'Asia/Calcutta--330');
  const oldIds = [...f.scheduled.keys()];
  await reconcileReminders(f.adapter, settings, false, 'Europe/London-0');
  assert.equal(f.scheduled.size, 3); assert.ok(oldIds.every(id => !f.scheduled.has(id)));
  const winterIds = [...f.scheduled.keys()];
  await reconcileReminders(f.adapter, settings, false, 'Europe/London--60');
  assert.equal(f.scheduled.size, 3); assert.ok(winterIds.every(id => !f.scheduled.has(id)));
});
