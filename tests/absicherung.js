// Absicherungen: Verlauf (Buchen/Löschen/Verschieben), Abpfiff speichert gleich, Abbrechen vor Anpfiff,
// automatischer Abpfiff (60 Min. ohne Buchung / Uhr bei 120'), Spielzeit höchstens 100', Minutenbonus höchstens 10, Löschen nach 12 Std.
const L = require('./lib.js');
(async () => {
  const t = await L.setup(); const { p, c } = t;
  p.on('pageerror', e => console.log('STACK', e.stack.split('\n').slice(0, 4).join(' / ')));
  const fresh = () => p.evaluate(() => Promise.all([import('./js/core/game.js'), import('./js/router.js')]).then(([g, r]) => { g.replaceGame(g.freshGame()); r.show('start', { tab: true }); })).then(() => p.waitForTimeout(400));
  const log = [], saved = [];
  await p.route(/supabase\.co\/rest\/v1\/(buchungen|spiele)/, r => { const q = r.request();
    if (q.method() !== 'POST') return r.continue();
    const b = JSON.parse(q.postData());
    if (q.url().includes('buchungen')) log.push(...b); else saved.push(b);
    return r.fulfill({ status: 201, body: '' }); });
  const S = () => p.evaluate(() => import('./js/core/game.js').then(g => JSON.parse(JSON.stringify(g.store.S))));
  const flush = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))).then(() => p.waitForTimeout(6000));
  const show = rows => rows.map(r => [r.art, r.name, r.punkte, r.label, r.minute, r.info].filter(x => x != null && x !== '').join(' ')).join(' | ');

  /* 1) Abbrechen vor dem Anpfiff */
  await c('[data-st="new"]'); await p.waitForTimeout(300); await c('[data-pick="p:Klenk"]'); if (await p.$eval('#goBtn', e => e.disabled)) await c('[data-pick^="o:"]');
  await c('#goBtn'); await p.waitForTimeout(400); await c('[data-nav="edit"]'); await p.waitForTimeout(300);
  await c('[data-do="discard-yes"]'); await p.waitForTimeout(500);
  console.log('Abbrechen vor Anpfiff:', (await S()).match ? 'Spiel noch da' : 'weg', '| Ansicht:', await p.evaluate(() => import('./js/router.js').then(r => r.nav.current)));

  /* 2) Verlauf: buchen, löschen, anderem Spieler geben */
  await fresh();
  await c('[data-st="new"]'); await p.waitForTimeout(300);
  if (await p.$eval('[data-pick="multi"]', e => e.getAttribute('aria-pressed')) !== 'true') await c('[data-pick="multi"]');
  await p.waitForTimeout(150);
  for (const id of ['Klenk', 'Krauss']) { if (await p.$eval('[data-pick="p:' + id + '"]', e => e.getAttribute('aria-pressed')) !== 'true') await c('[data-pick="p:' + id + '"]'); await p.waitForTimeout(100); }
  if (await p.$eval('#goBtn', e => e.disabled)) await c('[data-pick^="o:"]');
  await c('#goBtn'); await p.waitForTimeout(400); await c('[data-nav="edit"]'); await p.waitForTimeout(300); await c('[data-do="clock"]'); await p.waitForTimeout(200);
  console.log('Spieler im Spiel:', ((await S()).squad || []).map(x => x.p).join(','));
  await c('.tabs [data-tab="att"]'); await p.waitForTimeout(200);
  await c('#actList [data-k="pf3"]'); await p.waitForTimeout(100); await c('#actList [data-k="cross"]'); await p.waitForTimeout(100); await c('#actList [data-k="corner"]'); await p.waitForTimeout(150);
  const chip = async l => { await p.evaluate(l => [...document.querySelectorAll('#undoTx .rbc')].find(x => x.textContent.includes(l)).click(), l); await p.waitForTimeout(150); };
  console.log('Zuletzt:', await p.$$eval('#undoTx .rbc', e => e.map(x => x.textContent).join(' | ')), '| Spieler:', ((await S()).squad || []).length);
  await chip('Flanke'); await c('[data-rb-del]'); await p.waitForTimeout(150);               // Flanke löschen
  await chip('Ecke'); await c('[data-rb-to="1"]'); await p.waitForTimeout(150);              // Ecke → Krauss
  /* Tor über den Assistenten: Torschütze, dann Vorlage → im Verlauf nur hinzugefügt, nichts „gelöscht“ */
  await c('.tabs [data-tab="spiel"]'); await p.waitForTimeout(200); await c('#edit [data-k="tg"]'); await p.waitForTimeout(400);
  await c('[data-ga="sc:0"]'); await p.waitForTimeout(150); await c('[data-ga="sb:sot"]'); await p.waitForTimeout(150); await c('[data-ga="next"]'); await p.waitForTimeout(300);
  await c('[data-ga="as:1"]'); await p.waitForTimeout(150); await c('[data-ga="done"]'); await p.waitForTimeout(300);
  await c('.tabs [data-tab="att"]'); await p.waitForTimeout(200);
  await flush();
  console.log('Verlauf:', show(log));

  /* 3) Abpfiff & speichern: ein Tipp + Bestätigung, gespeichert ohne weiteren Knopf */
  await c('.tabs [data-tab="spiel"]'); await p.waitForTimeout(200);
  console.log('Knöpfe Spielende:', await p.$$eval('#editBody [data-do="end"], #editBody [data-do="reset"]', e => e.map(x => x.textContent).join(' / ')));
  for (let i = 0; i < 30; i++) await c('[data-do="m+1"]');
  await c('[data-do="end"]'); await p.waitForTimeout(150); await c('[data-do="end-yes"]'); await p.waitForTimeout(2500);
  console.log('Nach Abpfiff gespeichert:', saved.map(x => x.player + ' ' + x.minutes + '’ ' + x.points + 'P').join(', ') || 'nichts', '| Anzeige:', await p.$eval('.svc', e => e.textContent).catch(() => '-'));
  await flush(); console.log('Verlauf danach:', show(log.slice(-4)));

  /* 4) Vergessen: 61 Minuten ohne Buchung, Uhr läuft weiter → automatisch beendet auf Stand der letzten Buchung */
  saved.length = 0;
  await fresh(); await L.startGame(t, ['Reule']);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('matchday-punkte-v3')); const now = Date.now();
    s.clock = { offset: 0, startedAt: now - 130 * 60e3 }; s.at = now - 61 * 60e3; s.events.push({ id: 99, key: 'duel', label: 'Gewonnener Zweikampf', pts: 5, t: 600, ts: now - 61 * 60e3 }); s.rev = 9999;
    localStorage.setItem('matchday-punkte-v3', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
  let s = await S();
  const el = s.clock.offset / 60;
  console.log('Auto-Abpfiff:', s.ended ? 'ja' : 'nein', '| Uhr steht bei', Math.round(el) + '’ (letzte Buchung vor 61 Min., Anpfiff vor 130 Min.)', '| gespeichert:', saved.map(x => x.minutes + '’ ' + x.points + 'P, Minutenbonus ' + (x.events.find(e => e.l === 'Minutenbonus') || {}).p).join(', ') || 'nichts', '| Hinweis:', await p.evaluate(() => (document.getElementById('toast') || {}).textContent));

  /* 5) Uhr läuft seit 9 Stunden, aber jemand bucht noch → Abpfiff bei 120', Spielzeit/Bonus gedeckelt */
  saved.length = 0;
  await fresh(); await L.startGame(t, ['Schauss']);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('matchday-punkte-v3')); const now = Date.now(); s.clock = { offset: 0, startedAt: now - 9 * 3600e3 }; s.at = now; s.created = now - 9.1 * 3600e3; s.rev = 99999; localStorage.setItem('matchday-punkte-v3', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
  s = await S();
  console.log('Uhr 9 Std.:', s.ended ? 'beendet' : 'läuft', 'bei', Math.round(s.clock.offset / 60) + '’', '| gespeichert:', saved.map(x => x.minutes + '’, Minutenbonus ' + (x.events.find(e => e.l === 'Minutenbonus') || {}).p).join(', ') || 'nichts');

  /* 6) 12 Stunden alt, nicht gespeichert → gelöscht */
  await fresh(); await L.startGame(t, ['Klenk']);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('matchday-punkte-v3')); s.created = Date.now() - 13 * 3600e3; s.rev = 999999; localStorage.setItem('matchday-punkte-v3', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
  console.log('Nach 13 Std.:', (await S()).match ? 'Spiel noch da' : 'gelöscht', '|', await p.evaluate(() => (document.getElementById('toast') || {}).textContent));
  console.log('Fehler:', t.errs.length ? t.errs : 'keine'); await t.b.close();
})();
