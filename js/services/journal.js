/* Verlauf aller Buchungen (Tabelle buchungen, Migration 015): eine Zeile je Aktion – zum Nachtragen, falls doch mal
   etwas verloren geht. Nach jedem Speichern (hooks.journal) werden die Ereignisse jedes Spielers mit dem zuletzt
   protokollierten Stand (Slot-Feld lgm) verglichen: neu = 'add', weg = 'del', bei einem anderen Spieler wieder
   aufgetaucht = 'move'. Dazu Anpfiff/Abpfiff ('start'/'end'), Speichern ('save'), Verwerfen ('discard') und
   Korrekturen im Spiel-Detail ('fix'). Einträge warten in einer Schlange (localStorage + IndexedDB) und gehen alle
   paar Sekunden gesammelt raus – auch nach Funkloch. Lesen dürfen nur Admins. */
import { KEYS } from '../config.js';
import { readJson, writeJson } from '../core/util.js';
import { vaultGet, vaultSet } from '../core/vault.js';
import { PL } from '../data/players.js';
import { CL } from '../data/clubs.js';
import { store, hooks, eachPlayer, isMulti, teamOf } from '../core/game.js';
import { rest } from './api.js';

const MAX_QUEUE = 3000, EVERY = 5000;
const idk = e => (e.ts || 'i' + e.id) + '|' + e.key;
const snap = evs => Object.fromEntries(evs.map(e => [idk(e), [e.key, e.label, e.pts, e.t, e.grp || null, e.ts || null]]));
export const fullName = id => { const p = PL[id]; return p ? (p.vn ? p.vn + ' ' + p.n : p.n) : String(id || ''); };
const minute = t => (t != null && t >= 0 ? Math.min(200, Math.floor(t / 60) + 1) : null);
const gidOf = S => (isMulti() ? (S.cur === 0 ? S.uid : S.squad[0].uid) : S.uid) || 'unbekannt';
const clubName = id => (CL[id] || {}).n || '';

/* ---------- Schlange ---------- */
let queue = readJson(KEYS.journal, null) || [];
vaultGet('journal').then(j => { try { const v = JSON.parse(j); if (Array.isArray(v) && v.length > queue.length) queue = v; } catch (e) {} });
function persist() { writeJson(KEYS.journal, queue); vaultSet('journal', JSON.stringify(queue)); }
function push(entries) {
  if (!entries.length) return;
  queue = queue.concat(entries).slice(-MAX_QUEUE);
  persist();
}

/* Eintrag für das laufende Spiel */
function entry(art, o = {}) {
  const S = store.S;
  return Object.assign({ zeit: new Date(o.ts || Date.now()).toISOString(), spiel: gidOf(S), art, von: (S.by || '').slice(0, 60) || null }, o.f || {});
}
const eventFields = (pid, v) => ({ spieler: pid, name: fullName(pid).slice(0, 80), aktion: v[0], label: String(v[1] || '').slice(0, 80), punkte: v[2], minute: minute(v[3]) });
/* Team-Tor/Gegentor einmal für alle (nicht je Spieler) */
const teamGoal = v => ({ spieler: null, name: (v[0] === 'tg' ? clubName(teamOf(store.S.match)) : clubName(store.S.match.o)).slice(0, 80), aktion: v[0],
  label: v[0] === 'tg' ? 'Tor' : 'Gegentor', punkte: null, minute: minute(v[3]) });

/* ---------- Vergleich nach jedem Speichern ---------- */
function diff() {
  const S = store.S;
  if (S.remote || !S.match) return;
  const adds = [], dels = [], grpSeen = new Set(), out = [];
  /* Anpfiff einmal vermerken */
  if (!S.lgStart && !S.manual && (S.clock.startedAt || S.clock.offset > 0)) { S.lgStart = 1; out.push(entry('start', { f: { name: clubName(teamOf(S.match)) + ' – ' + clubName(S.match.o) } })); }
  eachPlayer(() => {
    const P = store.S;
    /* Spiele von vor diesem Update: ab jetzt protokollieren, nicht alles Bisherige */
    if (!P.lgm) { P.lgm = snap(P.events); return; }
    const now = new Map(P.events.map(e => [idk(e), e]));
    for (const [k, e] of now) if (!P.lgm[k]) adds.push({ p: P.match.p, k, v: snap([e])[k] });
    for (const k of Object.keys(P.lgm)) if (!now.has(k)) dels.push({ p: P.match.p, k, v: P.lgm[k] });
    P.lgm = snap(P.events);
  });
  /* Gleiche Aktion beim selben Spieler weg und wieder da (Tor-Assistent baut seine Buchungen bei jedem Tipp neu) → keine Änderung */
  for (let i = adds.length - 1; i >= 0; i--) {
    const a = adds[i], j = dels.findIndex(d => d.p === a.p && d.v[0] === a.v[0] && d.v[1] === a.v[1] && d.v[2] === a.v[2] && d.v[3] === a.v[3]);
    if (j >= 0) { adds.splice(i, 1); dels.splice(j, 1); }
  }
  for (const a of adds) {
    const v = a.v, team = v[0] === 'tg' || v[0] === 'cg';
    if (team) { if (S.manual || grpSeen.has('+' + (v[4] || a.k))) continue; grpSeen.add('+' + (v[4] || a.k)); out.push(entry('add', { ts: v[5], f: teamGoal(v) })); continue; }
    /* Derselbe Eintrag ist bei einem anderen Spieler verschwunden → einem anderen Spieler gegeben */
    const from = dels.findIndex(d => d.k === a.k && d.p !== a.p);
    if (from >= 0) { const d = dels.splice(from, 1)[0]; out.push(entry('move', { f: Object.assign(eventFields(a.p, v), { info: ('von ' + fullName(d.p)).slice(0, 120) }) })); continue; }
    out.push(entry('add', { ts: v[5], f: eventFields(a.p, v) }));
  }
  for (const d of dels) {
    const v = d.v, team = v[0] === 'tg' || v[0] === 'cg';
    if (team) { if (S.manual || grpSeen.has('-' + (v[4] || d.k))) continue; grpSeen.add('-' + (v[4] || d.k)); out.push(entry('del', { f: teamGoal(v) })); continue; }
    out.push(entry('del', { f: eventFields(d.p, v) }));
  }
  /* Abpfiff einmal vermerken */
  if (S.ended && !S.lgEnd) { S.lgEnd = 1; out.push(entry('end', { f: { name: clubName(teamOf(S.match)) + ' – ' + clubName(S.match.o), info: S.autoEnd ? 'automatisch' : null } })); }
  if (!S.ended && S.lgEnd) S.lgEnd = 0;
  push(out);
}

/* ---------- Einzelne Vermerke von außen ---------- */
/* Gespeichert: je Spieler mit Punkten und Minuten */
export function logSave(pid, points, minutes) { push([entry('save', { f: { spieler: pid, name: fullName(pid).slice(0, 80), punkte: points, minute: Math.min(200, minutes || 0), label: 'Gespeichert' } })]); }
/* Spiel verworfen (von Hand oder nach 12 Stunden) */
export function logDiscard(reason) { if (store.S.match) push([entry('discard', { f: { name: clubName(teamOf(store.S.match)) + ' – ' + clubName(store.S.match.o), info: reason || null } })]); }
/* Korrektur an einem gespeicherten Spiel (Spiel-Detail, Admin) */
export function logFix(g, art, item, by) {
  push([{ zeit: new Date().toISOString(), spiel: g.uid, art: 'fix', spieler: g.player, name: fullName(g.player).slice(0, 80), aktion: item.k || null,
    label: String(item.l || '').slice(0, 80), punkte: item.p != null ? item.p : null, minute: minute(item.t), info: art, von: (by || '').slice(0, 60) || null }]);
}

/* ---------- Senden ---------- */
let busy = false, pause = 0;
async function flush() {
  if (busy || !queue.length || !navigator.onLine || Date.now() < pause) return;
  busy = true;
  const batch = queue.slice(0, 200);
  try {
    await rest('buchungen', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(batch) });
    queue = queue.slice(batch.length); persist();
  } catch (e) {
    /* Abgelehnte Einträge (z. B. zu alt) nicht ewig wiederholen; sonst später nochmal */
    if (e.status === 400 || e.status === 403 || e.status === 409) { queue = queue.slice(batch.length); persist(); }
    pause = Date.now() + 30000;
  }
  busy = false;
}
export function startJournal() {
  hooks.journal = diff;
  setInterval(flush, EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('online', flush);
  flush();
}

/* ---------- Lesen (Admin) ---------- */
export async function loadJournal(beforeId) {
  const r = await rest('buchungen?select=*&order=id.desc&limit=150' + (beforeId ? '&id=lt.' + beforeId : ''));
  return r.json();
}
