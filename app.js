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
          <div class="chips">${p.genres.map(g => `<span class="chip">${esc(g)}</span>`).join("")}</div>
          ${bookList(p.books)}
          ${p.notes ? `<div class="note">${esc(p.notes)}</div>` : ""}</div></div>
          ${admin && !data.drawn ? `<button class="x" data-n="${esc(p.name)}" title="Remove">×</button>` : ""}</div>`).join("")
        : '<p class="note">No one yet. Be the first!</p>';
      document.querySelectorAll(".x").forEach(b => b.onclick = async () => {
        if (!confirm("Remove " + b.dataset.n + "?")) return;
        const r = await post({ action: "remove", room, admin, name: b.dataset.n });
        if (r.error) say(r.error); refresh();
      });
      $("addCard").classList.toggle("hidden", data.drawn);
      $("drawBtn").disabled = data.drawn;
      $("revealCard").classList.toggle("hidden", !data.drawn);
      const sel = $("me"), cur = sel.value;
      sel.innerHTML = data.people.map(p => `<option>${esc(p.name)}</option>`).join("");
      if (cur) sel.value = cur;
    }

    $("addBtn").onclick = async () => {
      const name = $("name").value.trim(), pin = $("pin").value.trim();
      const genres = $("genres").value.split(",").map(s => s.trim()).filter(Boolean);
      const addSay = t => {
        const el = $("addMsg") || $("msg"); // $("msg") is the fallback if the page is an older version
        el.textContent = t;
        el.style.color = /^(You're in|Saving)/.test(t) ? "var(--forest)" : "var(--terracotta-d)";
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      };
      const books = lines("books"), owned = lines("owned");
      if (!name || !genres.length) return addSay("Add your name and at least one genre.");
      const err = checkBooks(books, 1, 3, "Books you'd love") || checkBooks(owned, 0, 5, "Books you already own");
      if (err) return addSay(err);
      if (!/^\d{4}$/.test(pin)) return addSay("Choose a 4-digit PIN (you'll need it to see your match).");
      $("addBtn").disabled = true; addSay("Saving…");
      const r = await post({ action: "add", room, name, genres, books, owned, notes: $("notes").value.trim(), pin });
      $("addBtn").disabled = false;
      if (r.error) return addSay(r.error);
      $("name").value = $("genres").value = $("books").value = $("owned").value = $("notes").value = $("pin").value = "";
      addSay("You're in! Share the group link with everyone else."); refresh();
    };

    $("copyBtn").onclick = async () => {
      const link = location.origin + location.pathname + "?room=" + room; // no admin key
      try { await navigator.clipboard.writeText(link); say("Group link copied."); }
      catch (e) { say(link); }
    };

    $("drawBtn").onclick = async () => {
      if (!data || data.people.length < 3) return say("Need at least 3 people.");
      if (!confirm("Lock the list and draw? No one can join afterwards.")) return;
      say("Drawing…");
      const r = await post({ action: "draw", room, admin });
      say(r.error || "Drawn! Everyone can now reveal their match."); refresh();
    };

    $("revealBtn").onclick = async () => {
      say("Checking…");
      const r = await post({ action: "reveal", room, name: $("me").value, pin: $("revealPin").value.trim() });
      if (r.error) { $("result").innerHTML = ""; return say(r.error); }
      say("");
      $("result").innerHTML = `<div class="match"><div class="note">You're buying a book for</div>
        <div class="name">${esc(r.name)}</div>
        <div class="chips">${r.genres.map(g => `<span class="chip">${esc(g)}</span>`).join("")}</div>
        <p class="note"><b>Books they'd love:</b></p>${bookList(r.books)}
        ${(r.owned || []).length ? `<p class="note"><b>Already owns (don't buy these):</b></p>${bookList(r.owned)}` : ""}
        ${r.notes ? `<p class="note">${esc(r.notes)}</p>` : ""}
        ${r.budget ? `<p class="note">Budget: ${esc(r.budget)}</p>` : ""}</div>`;
    };

    refresh();
    setInterval(() => { if (!document.hidden) refresh(); }, 15000); // pick up new people
  }
}
