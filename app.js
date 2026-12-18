import { SCRIPT_URL } from "./config.js";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const say = t => $("msg").textContent = t;

// ---- book validation (the server checks again) ----
// Format, one per line: "Title by Author" (or "Title - Author").
// FUTURE: replace/extend checkBook() with a lookup (Open Library / Google Books API).
const BOOK_RE = /^(.{2,100})\s+(?:by|-|–)\s+(.{2,60})$/i;
const lines = id => ($(id) ? $(id).value : "").split("\n").map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
function checkBook(l) { return !/[<>{}|]/.test(l) && BOOK_RE.test(l); }
function checkBooks(list, min, max, label) {
  if (list.length < min) return `Add at least ${min} book in "${label}", like: Dune by Frank Herbert`;
  if (list.length > max) return `"${label}": maximum ${max} books.`;
  const bad = list.find(l => !checkBook(l));
  if (bad) return `"${bad}" is not in the format: Title by Author`;
  const keys = list.map(l => l.toLowerCase());
  if (new Set(keys).size !== keys.length) return `"${label}" has a book listed twice.`;
  return "";
}
const bookList = bs => (bs || []).map(b => `<div class="note">📖 ${esc(b.title)} <i>by ${esc(b.author)}</i></div>`).join("");
const params = new URLSearchParams(location.search);
const room = params.get("room"), admin = params.get("admin");
let data = null;

if (SCRIPT_URL.startsWith("PASTE")) {
  $("setupWarn").classList.remove("hidden");
} else {
  // text/plain avoids a CORS preflight, which Apps Script doesn't answer
  const NET_ERR = "Could not reach the server. Check your internet and that the Apps Script web app is deployed with access set to Anyone.";
  const post = body => fetch(SCRIPT_URL, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) })
    .then(r => r.json()).catch(() => ({ error: NET_ERR }));
  const get = r => fetch(SCRIPT_URL + "?action=get&room=" + encodeURIComponent(r))
    .then(r => r.json()).catch(() => ({ error: NET_ERR }));

  if (!room) {
    $("landing").classList.remove("hidden");
    $("createBtn").onclick = async () => {
      const group = $("group").value.trim();
      if (!group) return alert("Give your group a name.");
      $("createBtn").disabled = true; $("createBtn").textContent = "Creating…";
      const r = await post({ action: "create", group, budget: $("budget").value.trim() });
      if (r.error) { alert(r.error); $("createBtn").disabled = false; $("createBtn").textContent = "Create group"; return; }
      location.search = `?room=${r.room}&admin=${r.admin}`;
    };
    $("joinBtn").onclick = () => { const c = $("code").value.trim(); if (c) location.search = "?room=" + encodeURIComponent(c); };
  } else {
    $("roomArea").classList.remove("hidden");
    if (admin) $("adminNote").classList.remove("hidden");
    $("drawBtn").classList.toggle("hidden", !admin);
    $("drawNote").classList.toggle("hidden", !admin);

    const refresh = async () => {
      try {
        const d = await get(room);
        if (d.error) { $("roomTitle").textContent = d.error; return; }
        data = d; render();
      } catch (e) { say("Could not reach the server. Check your internet."); }
    };

    function render() {
      $("roomTitle").textContent = data.group;
      $("budgetNote").textContent = data.budget ? "Suggested budget: " + data.budget : "";
      $("count").textContent = data.people.length;
      $("list").innerHTML = data.people.length ? data.people.map(p => `
        <div class="row"><div class="who"><div class="avatar">${esc(p.name[0].toUpperCase())}</div><div><b>${esc(p.name)}</b>