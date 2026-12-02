/* Verlauf aller Buchungen (Admin): eine Zeile je Eintrag, neueste oben – Datum, Spieler, Punkte, Aktion, Minute.
   Korrekturen sind markiert (gelöscht = durchgestrichen, verschoben, Korrektur im Spiel-Detail). Daten: services/journal.js */
import { $, esc, fmt, cls, toast } from '../core/util.js';
import { loadJournal } from '../services/journal.js';

const st = { rows: [], busy: false, end: false, err: '' };
const two = n => (n < 10 ? '0' : '') + n;
const day = d => two(d.getDate()) + '.' + two(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2);
const SYS = { start: 'Anpfiff', end: 'Abpfiff', save: 'Gespeichert', discard: 'Gelöscht' };

function line(r) {
  const d = new Date(r.zeit), min = r.minute != null ? r.minute + '’' : '';
  if (SYS[r.art]) {
    const what = SYS[r.art] + (r.art === 'save' ? ' · ' + (r.punkte != null ? fmt(r.punkte) + ' P' : '') + (r.minute ? ' · ' + r.minute + '’' : '') : '') + (r.info ? ' · ' + r.info : '');
    return '<li class="jr-sys"><span class="jr-d">' + day(d) + '</span><span class="jr-n">' + esc(r.name || '') + '</span><span class="jr-l">' + esc(what) + '</span></li>';
  }
  const tag = r.art === 'del' ? '<i class="jr-tag del">gelöscht</i>' : r.art === 'move' ? '<i class="jr-tag">' + esc(r.info || 'verschoben') + '</i>'
    : r.art === 'fix' ? '<i class="jr-tag fix">Korrektur · ' + esc(r.info || '') + '</i>' : '';
  return '<li class="jr-' + r.art + '"><span class="jr-d">' + day(d) + '</span><span class="jr-n">' + esc(r.name || '') + '</span>' +
    '<span class="jr-l">' + (r.punkte != null ? '<b class="' + cls(r.punkte) + '">' + fmt(r.punkte) + '</b> ' : '') + esc(r.label || '') + (min ? ' <em>' + min + '</em>' : '') + tag + '</span></li>';
}
/* Als Text zum Kopieren (wie die Liste, eine Zeile je Eintrag) */
const text = () => st.rows.map(r => {
  const d = day(new Date(r.zeit)), art = r.art === 'del' ? ' [gelöscht]' : r.art === 'move' ? ' [' + (r.info || 'verschoben') + ']' : r.art === 'fix' ? ' [Korrektur ' + (r.info || '') + ']' : '';
  if (SYS[r.art]) return d + '  ' + (r.name || '') + '  ' + SYS[r.art] + (r.punkte != null ? ' ' + fmt(r.punkte) : '') + (r.info ? ' ' + r.info : '');
  return d + '  ' + (r.name || '') + '  ' + (r.punkte != null ? fmt(r.punkte) + ' ' : '') + (r.label || '') + (r.minute != null ? ' ' + r.minute + '’' : '') + art;
}).join('\n');

function html() {
  let h = '<div class="jr-top"><button type="button" class="cmp-x" data-jr="back" aria-label="Zurück">‹</button><b>Verlauf</b><button type="button" class="lnk inline" data-jr="copy">Kopieren</button></div>';
  if (st.err) h += '<p class="hmsg">' + esc(st.err) + '</p>';
  if (!st.rows.length && !st.busy && !st.err) h += '<p class="hmsg">Noch nichts gebucht.</p>';
  h += '<ul class="jr">' + st.rows.map(line).join('') + '</ul>';
  if (st.busy) h += '<p class="hmsg">Lädt …</p>';
  else if (!st.end && st.rows.length) h += '<button type="button" class="btn full" data-jr="more">Mehr laden</button>';
  return h;
}
const draw = () => { const b = $('adminBody'); if (b && b.querySelector('.jr-top')) b.innerHTML = html(); };

async function more() {
  if (st.busy || st.end) return;
  st.busy = true; draw();
  try {
    const last = st.rows[st.rows.length - 1], rows = await loadJournal(last ? last.id : null);
    st.rows = st.rows.concat(rows); st.end = rows.length < 150; st.err = '';
  } catch (e) { st.err = e.status === 404 ? 'Tabelle „buchungen“ fehlt – Migration 015 ausführen.' : 'Konnte nicht laden: ' + e.message; }
  st.busy = false; draw();
}

/* Öffnet den Verlauf im Admin-Bereich; back() zeichnet die Admin-Seite wieder */
let goBack = () => {};
export function openJournal(back) {
  goBack = back;
  Object.assign(st, { rows: [], busy: false, end: false, err: '' });
  $('adminBody').innerHTML = html(); window.scrollTo(0, 0);
  more();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-jr]');
  if (!b) return;
  const k = b.dataset.jr;
  if (k === 'back') goBack();
  else if (k === 'more') more();
  else if (k === 'copy') { try { navigator.clipboard.writeText(text()).then(() => toast('Verlauf kopiert'), () => toast('Kopieren ging nicht', 'bad')); } catch (err) { toast('Kopieren ging nicht', 'bad'); } }
});
