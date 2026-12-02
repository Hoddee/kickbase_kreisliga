/* Wächter für das laufende Spiel (läuft beim Start, jede halbe Minute und beim Zurückholen der App):
   - Vergessen zu beenden: 60 Minuten ohne jede Buchung (Uhr läuft oder steht) oder Uhr bei 120' → automatischer Abpfiff.
     Die Uhr bleibt dabei auf dem Stand der letzten Buchung stehen, nicht auf „jetzt“. Danach wird gleich gespeichert.
   - Beendet, aber nicht gespeichert (z. B. kein Netz): Speichern wird wiederholt.
   - Nach 12 Stunden weder beendet noch gespeichert: Spiel wird gelöscht (auch Live-Stand und Sicherung).
   Nicht für Mitbucher (die haben nur eine Kopie). */
import { store, started, elapsed, endGame, allSaved, replaceGame, freshGame, applyMatchNames } from '../core/game.js';
import { logDiscard } from './journal.js';

export const IDLE_MIN = 60, CLOCK_MAX_MIN = 120, DROP_H = 12;

/* Zeitpunkt, an dem das Spiel angelegt wurde (ältere Spiele: erste Buchung oder letzte Aktivität) */
function createdAt(S) {
  if (S.created) return S.created;
  let t = Infinity;
  const evs = S.squad ? S.squad.flatMap((x, i) => (i === S.cur ? S.events : x.events) || []) : S.events;
  for (const e of evs) if (e.ts && e.ts < t) t = e.ts;
  return t < Infinity ? t : S.at || Date.now();
}

let hooksOut = { save: () => {}, discarded: () => {}, ended: () => {} };
export function check() {
  const S = store.S, now = Date.now();
  if (S.remote || !S.match) return;
  if (S.ended && allSaved()) return;
  /* 12 Stunden: weg damit */
  if (now - createdAt(S) > DROP_H * 3600e3) {
    logDiscard('nach ' + DROP_H + ' Std. nicht gespeichert');
    replaceGame(freshGame({ pos: S.pos })); applyMatchNames();
    hooksOut.discarded();
    return;
  }
  /* Vergessen: automatisch abpfeifen (nicht beim Nachtrag) */
  if (!S.ended && !S.manual && started()) {
    const last = S.at || now, run = !!S.clock.startedAt;
    const idle = now - last > IDLE_MIN * 60e3, tooLong = run && elapsed() >= CLOCK_MAX_MIN * 60;
    if (idle || tooLong) {
      /* Uhr auf den Stand der letzten Aktivität zurück (bzw. 120') */
      const atLast = run ? S.clock.offset + Math.max(0, (last - S.clock.startedAt) / 1000) : S.clock.offset;
      S.autoEnd = 1; S.saveWanted = 1;
      endGame(Math.min(idle ? atLast : elapsed(), CLOCK_MAX_MIN * 60));
      hooksOut.ended();
    }
  }
  /* Beendet und Speichern gewünscht, aber noch nicht geklappt: nochmal */
  if (S.ended && S.saveWanted && !allSaved() && navigator.onLine !== false) hooksOut.save();
}

/* save(): speichert das beendete Spiel; discarded()/ended(): Ansicht anpassen */
export function startGuard(h) {
  hooksOut = Object.assign(hooksOut, h);
  check();
  setInterval(check, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(check, 300); });
}
