import { SCRIPT_URL } from "./config.js";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const say = t => $("msg").textContent = t;
const params = new URLSearchParams(location.search);
const room = params.get("room"), admin = params.get("admin");
let data = null;

if (SCRIPT_URL.startsWith("PASTE")) {
  $("setupWarn").classList.remove("hidden");
} else {
  // text/plain avoids a CORS preflight, which Apps Script doesn't answer
  const post = body => fetch(SCRIPT_URL, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) }).then(r => r.json());
  const get = r => fetch(SCRIPT_URL + "?action=get&room=" + encodeURIComponent(r)).then(r => r.json());

  if (!room) {
    $("landing").classList.remove("hidden");
    $("createBtn").onclick = async () => {
      const group = $("group").value.trim();
      if (!group) return alert("Give your group a name.");
      $("createBtn").disabled = true; $("createBtn").textContent = "Creating…";
      const r = await post({ action: "create", group, budget: $("budget").value.trim() });
      if (r.error) { alert(r.error); return; }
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
      if (!name || !genres.length) return say("Add your name and at least one genre.");
      if (!/^\d{4}$/.test(pin)) return say("Choose a 4-digit PIN (you'll need it to see your match).");
      $("addBtn").disabled = true; say("Saving…");
      const r = await post({ action: "add", room, name, genres, notes: $("notes").value.trim(), pin });
      $("addBtn").disabled = false;
      if (r.error) return say(r.error);
      $("name").value = $("genres").value = $("notes").value = $("pin").value = "";
      say("You're in! Share the group link with everyone else."); refresh();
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
        ${r.notes ? `<p class="note">${esc(r.notes)}</p>` : ""}
        ${r.budget ? `<p class="note">Budget: ${esc(r.budget)}</p>` : ""}</div>`;
    };

    refresh();
    setInterval(() => { if (!document.hidden) refresh(); }, 15000); // pick up new people
  }
}
