// Claude Scheduler: menu bar version (no install, no Node, no npm).
// Puts a ⏰ in the top-right macOS menu bar. Click it -> "Schedule a message...".
//
// Run it one of two ways:
//   A) Terminal:  osascript -l JavaScript ~/Downloads/ClaudeScheduler.js
//   B) Script Editor: open this file, set the language dropdown to JavaScript, click Run.
// Keep it running (Terminal window or Script Editor open) until your messages are sent.
// The Mac must be awake and unlocked at send time. Don't touch the keyboard while sending.

ObjC.import('Cocoa');

const TITLE = 'Claude Scheduler';
const CLAUDE = 'Claude';
const SEARCH_KEY = 'k'; // Claude's "search chats" shortcut (Command + K)

const sa = Application.currentApplication();
sa.includeStandardAdditions = true;
const se = Application('System Events');

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let jobs = []; // { id, when: Date, chat, message, status }
let nextId = 1;
let busy = false;
let statusItem, menu, handler;

function fmtTime(d) {
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12; if (h === 0) h = 12;
  return h + ':' + m + ' ' + ap;
}
function fmtDay(d) {
  return DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate();
}
function parseTime(s) {
  const m = s.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const ap = m[3] ? m[3].toLowerCase() : null;
  if (min > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
  } else if (h > 23) return null;
  return [h, min];
}
function ask(text, def, buttons) {
  return sa.displayDialog(text, {
    defaultAnswer: def,
    withTitle: TITLE,
    buttons: buttons || ['Cancel', 'Next'],
    defaultButton: (buttons || ['Cancel', 'Next'])[1]
  });
}
function info(text) {
  sa.displayDialog(text, { withTitle: TITLE, buttons: ['OK'], defaultButton: 'OK' });
}

// ---------- Menu ----------
function addItem(title, action, enabledTarget) {
  const item = menu.addItemWithTitleActionKeyEquivalent(title, action || '', '');
  if (action) item.target = handler;
  return item;
}
function rebuildMenu() {
  menu.removeAllItems;
  addItem('Schedule a message…', 'schedule:');
  const pending = jobs.filter((j) => j.status === 'scheduled');
  menu.addItem($.NSMenuItem.separatorItem);
  if (pending.length === 0) {
    addItem('No scheduled messages');
  } else {
    addItem('Scheduled (click to cancel):');
    pending.sort((a, b) => a.when - b.when).forEach((j) => {
      const where = j.chat === '' ? 'new chat' : j.chat;
      let label = fmtDay(j.when) + ' ' + fmtTime(j.when) + ' → ' + where + ': ' + j.message.replace(/\s+/g, ' ');
      if (label.length > 70) label = label.slice(0, 67) + '…';
      const item = addItem(label, 'cancel:');
      item.tag = j.id;
    });
  }
  menu.addItem($.NSMenuItem.separatorItem);
  addItem('Quit', 'quit:');
}

// ---------- Flow: create a job ----------
function scheduleFlow() {
  try {
    sa.activate();
    const now = new Date();
    const labels = [];
    const dayDates = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      let l = fmtDay(d);
      if (i === 0) l = 'Today (' + l + ')';
      if (i === 1) l = 'Tomorrow (' + l + ')';
      labels.push(l);
      dayDates.push(d);
    }
    const picked = sa.chooseFromList(labels, {
      withTitle: TITLE,
      withPrompt: 'Which day should the message be sent?',
      defaultItems: [labels[0]]
    });
    if (!picked || picked === false) return;
    const day = dayDates[labels.indexOf(picked[0])];

    let when = null;
    while (!when) {
      const t = ask('What time? (for example 3:30 PM or 15:30)', '').textReturned;
      const hm = parseTime(t);
      if (!hm) { info("Couldn't read that time. Try something like 3:30 PM."); continue; }
      const c = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hm[0], hm[1]);
      if (c <= new Date()) { info('That time has already passed. Pick a time in the future.'); continue; }
      when = c;
    }

    const chat = ask("Chat title, exactly as it appears in Claude's sidebar.\nLeave blank to start a new chat.", '').textReturned.trim();
    const message = ask('Message to send:', '').textReturned.trim();
    if (!message) { info('The message was empty, so nothing was scheduled.'); return; }

    const where = chat === '' ? 'a new chat' : 'the chat "' + chat + '"';
    sa.displayDialog('Will send to ' + where + ' on ' + fmtDay(when) + ' at ' + fmtTime(when) + ':\n\n' + message +
      '\n\nKeep this running and the Mac awake and unlocked until then.', {
      withTitle: TITLE, buttons: ['Cancel', 'Schedule'], defaultButton: 'Schedule'
    });

    jobs.push({ id: nextId++, when: when, chat: chat, message: message, status: 'scheduled' });
    // Keep the Mac from idle-sleeping until a few minutes after the send time.
    const secs = Math.ceil((when - new Date()) / 1000) + 300;
    try { sa.doShellScript('/usr/bin/caffeinate -i -t ' + secs + ' > /dev/null 2>&1 &'); } catch (e) {}
    rebuildMenu();
  } catch (e) {
    // Cancel button throws "User canceled": nothing to do.
    if (!/cancel/i.test(String(e.message || e))) console.log('schedule error: ' + e);
  }
}

// ---------- Sending ----------
function sendJob(job) {
  let oldClip = null;
  try { oldClip = sa.theClipboard(); } catch (e) {}
  try {
    job.status = 'sending';
    Application(CLAUDE).activate();
    sa.delay(1.2);

    if (job.chat === '') {
      try {
        se.processes.byName(CLAUDE).menuBars[0].menus.byName('File').menuItems.byName('New chat').click();
      } catch (e1) {
        try {
          se.processes.byName(CLAUDE).menuBars[0].menus.byName('File').menuItems.byName('New Chat').click();
        } catch (e2) {
          se.keystroke('n', { using: 'command down' });
        }
      }
      sa.delay(1.5);
    } else {
      sa.setTheClipboardTo(job.chat);
      se.keystroke(SEARCH_KEY, { using: 'command down' });
      sa.delay(0.6);
      se.keystroke('v', { using: 'command down' });
      sa.delay(0.9);
      se.keyCode(36);
      sa.delay(1.5);
    }

    sa.setTheClipboardTo(job.message);
    se.keystroke('v', { using: 'command down' });
    sa.delay(0.5);
    se.keyCode(36);

    job.status = 'sent';
    sa.displayNotification(job.message.slice(0, 80), { withTitle: 'Scheduled message sent' });
  } catch (e) {
    job.status = 'failed';
    sa.displayNotification('Check Accessibility and Automation permissions.', { withTitle: 'Scheduled message failed' });
    console.log('send error: ' + e);
  }
  if (oldClip !== null) { try { sa.setTheClipboardTo(oldClip); } catch (e) {} }
}

function tick() {
  if (busy) return;
  busy = true;
  try {
    const now = new Date();
    let changed = false;
    jobs.filter((j) => j.status === 'scheduled' && j.when <= now).forEach((j) => {
      if (now - j.when > 120000) {
        j.status = 'missed'; // never send late (e.g. Mac was asleep)
        sa.displayNotification('Missed: ' + j.message.slice(0, 60), { withTitle: 'Scheduled message missed' });
      } else {
        sendJob(j);
      }
      changed = true;
    });
    if (changed) rebuildMenu();
  } catch (e) {
    console.log('tick error: ' + e);
  }
  busy = false;
}

// ---------- App wiring ----------
ObjC.registerSubclass({
  name: 'SchedHandler',
  superclass: 'NSObject',
  methods: {
    'schedule:': {
      types: ['void', ['id']],
      implementation: function (sender) { scheduleFlow(); }
    },
    'cancel:': {
      types: ['void', ['id']],
      implementation: function (sender) {
        const id = Number(sender.tag);
        jobs = jobs.filter((j) => j.id !== id);
        rebuildMenu();
      }
    },
    'tick:': {
      types: ['void', ['id']],
      implementation: function (timer) { tick(); }
    },
    'quit:': {
      types: ['void', ['id']],
      implementation: function (sender) { $.NSApplication.sharedApplication.terminate(null); }
    }
  }
});

const app = $.NSApplication.sharedApplication;
app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);

handler = $.SchedHandler.alloc.init;
statusItem = $.NSStatusBar.systemStatusBar.statusItemWithLength($.NSVariableStatusItemLength);
statusItem.button.title = '⏰';
menu = $.NSMenu.alloc.initWithTitle(TITLE);
menu.autoenablesItems = true;
statusItem.menu = menu;
rebuildMenu();

$.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(1.0, handler, 'tick:', $(), true);

app.run;
