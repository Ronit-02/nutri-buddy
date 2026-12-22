const assert = require('node:assert/strict');
const { test, beforeEach } = require('node:test');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const platform = { OS: 'android' }, calls = [], scheduled = new Map();
let permission, responseListener, lastResponse, cleared;
const notifications = {
  AndroidImportance: { DEFAULT: 5 }, IosAuthorizationStatus: { DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', TIME_INTERVAL: 'timeInterval' },
  setNotificationHandler: value => { assert.equal(typeof value.handleNotification, 'function'); },
  setNotificationChannelAsync: async (...args) => { calls.push(['channel', ...args]); },
  getPermissionsAsync: async () => { calls.push(['check']); return permission; },
  requestPermissionsAsync: async options => { calls.push(['request', options]); permission = { granted: true, canAskAgain: true }; return permission; },
  getAllScheduledNotificationsAsync: async () => [...scheduled.keys()].map(identifier => ({ identifier })),
  scheduleNotificationAsync: async value => { calls.push(['schedule', value]); scheduled.set(value.identifier, value); return value.identifier; },
  cancelScheduledNotificationAsync: async id => { scheduled.delete(id); },
  addNotificationResponseReceivedListener: handler => { responseListener = handler; return { remove: () => { responseListener = undefined; } }; },
  getLastNotificationResponseAsync: async () => lastResponse,
  clearLastNotificationResponseAsync: async () => { cleared++; },
};
const originalLoad = Module._load;
Module._load = function (request, ...args) { return request === 'expo-notifications' ? notifications : request === 'react-native' ? { Platform: platform } : originalLoad.call(this, request, ...args); };
const { syncMealReminders, sendTestReminder, listenForReminderTaps } = require('../src/services/reminders.ts');
Module._load = originalLoad;
const settings = { reminders: true, reminderTimes: { breakfast: '08:00', lunch: '13:00', dinner: '20:00' } };
beforeEach(() => { calls.length = 0; scheduled.clear(); platform.OS = 'android'; permission = { granted: false, canAskAgain: true }; cleared = 0; lastResponse = null; });
test('native enable creates the Android channel before requesting permission and uses daily local triggers', async () => {
  assert.equal(await syncMealReminders(settings, true), 'scheduled');
  assert.equal(calls[0][0], 'channel');
  assert.ok(calls.findIndex(item => item[0] === 'request') > calls.findIndex(item => item[0] === 'channel'));
  const requests = [...scheduled.values()]; assert.equal(requests.length, 3);
  assert.deepEqual(requests.map(item => [item.trigger.type, item.trigger.hour, item.trigger.minute]), [['daily', 8, 0], ['daily', 13, 0], ['daily', 20, 0]]);
  assert.ok(requests.every(item => item.trigger.delivery === 'bestEffort' && item.content.sound === false && item.content.data.kind === 'meal-reminder'));
});
test('startup never requests permission; iOS authorization and provisional statuses are respected', async () => {
  assert.equal(await syncMealReminders(settings), 'blocked'); assert.equal(calls.some(item => item[0] === 'request'), false);
  platform.OS = 'ios';
  for (const status of [2, 3, 4]) {
    permission = { granted: false, canAskAgain: false, ios: { status } };
    assert.equal(await syncMealReminders(settings), 'scheduled');
  }
  permission = { granted: true, canAskAgain: false, ios: { status: 1 } };
  assert.equal(await syncMealReminders(settings), 'blocked'); assert.equal(scheduled.size, 0);
});
test('test reminder is a five-second one-off, survives daily reconciliation and fails honestly when blocked', async () => {
  permission = { granted: true, canAskAgain: false }; await sendTestReminder();
  const example = scheduled.get('nutribuddy-test-reminder-v1');
  assert.equal(example.trigger.seconds, 5); assert.equal(example.trigger.repeats, undefined);
  await syncMealReminders(settings); assert.ok(scheduled.has('nutribuddy-test-reminder-v1'));
  permission = { granted: false, canAskAgain: false }; await assert.rejects(sendTestReminder(), /blocked/);
});
test('notification taps only handle meal reminders, including cold start, and clear consumed responses', async () => {
  lastResponse = { notification: { request: { content: { data: { kind: 'meal-reminder' } } } } };
  let opened = 0; const stop = listenForReminderTaps(() => opened++);
  await new Promise(resolve => setImmediate(resolve)); assert.equal(opened, 1); assert.equal(cleared, 1);
  responseListener({ notification: { request: { content: { data: { kind: 'unrelated' } } } } }); assert.equal(opened, 1);
  responseListener(lastResponse); assert.equal(opened, 2); stop(); assert.equal(responseListener, undefined);
});
