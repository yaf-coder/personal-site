/**
 * Backend for yafeekhan.com/eos/. Runs inside the club's Google Sheet.
 * doPost logs a donation. doGet returns the public list: never an email or phone
 * number, and a name only when the donor chose to show it.
 *
 * Limits the script's access to this one spreadsheet:
 * @OnlyCurrentDoc
 */
const SHEET = 'Donations';
const HEADERS = ['ID', 'Logged at', 'Name', 'Email', 'Phone', 'Amount (USD)', 'Listing', 'Hide'];
const MAX_AMOUNT = 100000;

function sheet_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(SHEET);
  if (!sheet) {
    sheet = book.insertSheet(SHEET);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function rows_(sheet) {
  const count = sheet.getLastRow() - 1;
  return count > 0 ? sheet.getRange(2, 1, count, HEADERS.length).getValues() : [];
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function clean_(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

// The leading apostrophe makes Sheets store text as typed, so "=..." never runs as a formula.
function text_(value) {
  return "'" + value;
}

function doGet() {
  const entries = rows_(sheet_())
    .filter(function (r) { return r[0] && r[7] !== true && !clean_(r[7], 10).match(/^(true|yes|x)$/i); })
    .map(function (r) {
      return {
        name: r[6] === 'public' ? String(r[2]) : null,
        amount: Number(r[5]),
        date: new Date(r[1]).toISOString()
      };
    })
    .reverse();
  return json_({ ok: true, entries: entries });
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: "The donation wasn't logged. Reload the page and try again." });
  }
  if (!d || d.company) return json_({ ok: false, error: "The donation wasn't logged." });

  const id = clean_(d.id, 64);
  const name = clean_(d.name, 80);
  const email = clean_(d.email, 160);
  const phone = clean_(d.phone, 30);
  const digits = phone.replace(/\D/g, '').length;
  const amount = Math.round(Number(d.amount) * 100) / 100;
  const listing = d.listing === 'public' ? 'public' : 'amount';

  if (!/^[a-f0-9]{32}$/.test(id) || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      digits < 7 || digits > 15 || !(amount > 0 && amount <= MAX_AMOUNT)) {
    return json_({ ok: false, error: 'Check your details and try again.' });
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return json_({ ok: false, error: 'The list is busy. Try again in a moment.' });
  try {
    const sheet = sheet_();
    const seen = rows_(sheet).some(function (r) { return r[0] === id; });
    if (!seen) {
      sheet.appendRow([text_(id), new Date(), text_(name), text_(email), text_(phone), amount, listing, '']);
      SpreadsheetApp.flush();
    }
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
