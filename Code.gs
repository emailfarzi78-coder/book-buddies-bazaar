/**
 * Book Buddies Bazaar backend (Google Apps Script).
 * Paste this into Extensions > Apps Script of your Google Sheet, then Deploy > Web app
 * (Execute as: Me, Who has access: Anyone). See SETUP.md.
 *
 * Tabs created automatically:
 *   Rooms   - one row per group (history of all swaps)
 *   People  - everyone who joined, with genres, notes and PIN
 *   Matches - who buys for whom, with draw time
 * Matches and PINs never leave the server; only the sheet owner can see them.
 */
const SS = SpreadsheetApp.getActiveSpreadsheet();

function tab_(name, headers) {
  let s = SS.getSheetByName(name);
  if (!s) { s = SS.insertSheet(name); s.appendRow(headers); s.setFrozenRows(1); }
  return s;
}
const rooms_   = () => tab_("Rooms",   ["room", "group", "budget", "adminKey", "created", "drawn", "drawnAt"]);
const people_  = () => {
  const s = tab_("People", ["room", "name", "genres", "notes", "pin", "joined", "books", "owned"]);
  ensureCols_(s, ["books", "owned"]); // adds the new columns if the sheet was made by an older version
  s.getRange("E:E").setNumberFormat("@");
  return s;
};
const matches_ = () => tab_("Matches", ["room", "giver", "receiver", "drawnAt"]);

function rows_(s) {
  const v = s.getDataRange().getValues(), h = v.shift();
  return v.map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = r[j]); return o; });
}
const out_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const rand_ = n => Utilities.getUuid().replace(/-/g, "").slice(0, n);
const findRoom_ = code => rows_(rooms_()).find(r => String(r.room) === String(code));

function ensureCols_(s, cols) {
  const h = s.getRange(1, 1, 1, Math.max(s.getLastColumn(), 1)).getValues()[0].map(String);
  cols.forEach(c => { if (h.indexOf(c) < 0) { s.getRange(1, s.getLastColumn() + 1).setValue(c); h.push(c); } });
}

// ---- Book validation -------------------------------------------------------
// Accepted format, one book per line:  "Title by Author"  (or "Title - Author")
// FUTURE: to verify books against Open Library or Google Books, call the API
// inside parseBook_() after the format check and return null if no match is found.
function parseBook_(line) {
  const t = String(line || "").replace(/\s+/g, " ").trim();
  if (/[<>{}|]/.test(t)) return null;
  const m = t.match(/^(.{2,100})\s+(?:by|-|–)\s+(.{2,60})$/i); // greedy title so "Stand by Me by Stephen King" works
  return m ? { title: m[1].trim(), author: m[2].trim() } : null;
}

function parseBooks_(lines, min, max, label) {
  const list = (lines || []).map(l => String(l).trim()).filter(Boolean);
  if (list.length < min) return { error: `Add at least ${min} book in ${label}, like: Dune by Frank Herbert` };
  if (list.length > max) return { error: `${label}: maximum ${max} books.` };
  const books = [], seen = {};
  for (const l of list) {
    const b = parseBook_(l);
    if (!b) return { error: `"${l}" is not in the format: Title by Author` };
    const k = (b.title + "|" + b.author).toLowerCase();
    if (seen[k]) return { error: `"${l}" is listed twice.` };
    seen[k] = true; books.push(b);
  }
  return { books };
}
const safeJson_ = s => { try { return JSON.parse(s || "[]"); } catch (e) { return []; } };

function doGet(e) {
  const room = findRoom_(e.parameter.room);
  if (!room) return out_({ error: "Group not found" });
  const people = rows_(people_()).filter(p => String(p.room) === String(room.room))
    .map(p => ({ name: p.name, genres: String(p.genres).split("|").filter(Boolean), notes: p.notes, books: safeJson_(p.books) }));
  return out_({ group: room.group, budget: room.budget, drawn: room.drawn === "yes", people });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents);
    switch (b.action) {
      case "create": return out_(create_(b));
      case "add":    return out_(add_(b));
      case "remove": return out_(remove_(b));
      case "draw":   return out_(draw_(b));
      case "reveal": return out_(reveal_(b));
      default:       return out_({ error: "Unknown action" });
    }
  } catch (err) {
    return out_({ error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function create_(b) {
  if (!b.group) return { error: "Group name required" };
  const room = rand_(6), admin = rand_(10);
  rooms_().appendRow([room, String(b.group).slice(0, 80), String(b.budget || "").slice(0, 40), admin, new Date(), "", ""]);
  return { room, admin };
}

function add_(b) {
  const room = findRoom_(b.room);
  if (!room) return { error: "Group not found" };
  if (room.drawn === "yes") return { error: "The draw has already happened." };
  const name = String(b.name || "").trim().slice(0, 40);
  const genres = (b.genres || []).map(g => String(g).trim().replace(/\|/g, "")).filter(Boolean).slice(0, 15);
  if (!name || !genres.length) return { error: "Name and at least one genre needed." };
  if (!/^\d{4}$/.test(String(b.pin))) return { error: "PIN must be 4 digits." };
  const exists = rows_(people_()).some(p => String(p.room) === String(room.room) && String(p.name).toLowerCase() === name.toLowerCase());
  if (exists) return { error: "That name is already in the list." };
  const loved = parseBooks_(b.books, 1, 3, "Books you'd love");
  if (loved.error) return { error: loved.error };
  const owned = parseBooks_(b.owned, 0, 5, "Books you already own");
  if (owned.error) return { error: owned.error };
  const own = {}; owned.books.forEach(x => own[(x.title + "|" + x.author).toLowerCase()] = true);
  const clash = loved.books.find(x => own[(x.title + "|" + x.author).toLowerCase()]);
  if (clash) return { error: `You already own "${clash.title}". Pick a different book you'd love.` };
  people_().appendRow([room.room, name, genres.join("|"), String(b.notes || "").slice(0, 200), String(b.pin), new Date(),
    JSON.stringify(loved.books), JSON.stringify(owned.books)]);
  return { ok: true };
}

function remove_(b) {
  const room = findRoom_(b.room);
  if (!room || room.adminKey !== b.admin) return { error: "Only the organizer can remove people." };
  if (room.drawn === "yes") return { error: "Already drawn." };
  const p = rows_(people_()).find(r => String(r.room) === String(room.room) && r.name === b.name);
  if (p) people_().deleteRow(p._row);
  return { ok: true };
}

function draw_(b) {
  const room = findRoom_(b.room);
  if (!room || room.adminKey !== b.admin) return { error: "Only the organizer can draw." };
  if (room.drawn === "yes") return { error: "Already drawn." };
  const names = rows_(people_()).filter(p => String(p.room) === String(room.room)).map(p => p.name);
  if (names.length < 3) return { error: "Need at least 3 people." };
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const now = new Date(), m = matches_();
  names.forEach((n, i) => m.appendRow([room.room, n, names[(i + 1) % names.length], now])); // circle: nobody gets themselves
  const rs = rooms_();
  rs.getRange(room._row, 6, 1, 2).setValues([["yes", now]]);
  return { ok: true };
}

function reveal_(b) {
  const room = findRoom_(b.room);
  if (!room) return { error: "Group not found" };
  if (room.drawn !== "yes") return { error: "Not drawn yet." };
  const me = rows_(people_()).find(p => String(p.room) === String(room.room) && p.name === b.name);
  if (!me || String(me.pin) !== String(b.pin)) return { error: "Wrong name or PIN." };
  const m = rows_(matches_()).find(r => String(r.room) === String(room.room) && r.giver === b.name);
  const t = rows_(people_()).find(p => String(p.room) === String(room.room) && p.name === m.receiver);
  return { name: t.name, genres: String(t.genres).split("|").filter(Boolean), notes: t.notes,
           books: safeJson_(t.books), owned: safeJson_(t.owned), budget: room.budget };
}