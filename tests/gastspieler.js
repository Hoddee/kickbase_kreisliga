// Gastspieler: Spiele mit Gästen werden angezeigt; bekannte Gäste und eigene Vereine stehen bei „Neues Spiel“ wieder zur Auswahl
const L = require('./lib.js');
(async () => {
  const t = await L.setup(); const { p, c } = t;
  /* Vorgetäuschte Spiele: Gast bei VfR, Gast eines eigenen Vereins, eigener Gegner – plus ein Name mit Schadcode, der rausfliegen muss */
  const base = { season: '2026/2027', home: true, pos: 'MIT', us: 3, them: 1, minutes: 90, goals: 0, assists: 0, manual: false, team: 'vfr', created_at: '2026-12-05T15:00:00Z' };
  const extra = [
    Object.assign({}, base, { uid: 'testgast00001', player: 'gast:vfr:Salomon Mayer', opp: 'spiegel', points: 414, played_at: '2026-12-05T15:18:51Z' }),
    Object.assign({}, base, { uid: 'testgast00002', player: 'gast:x:SV Musterdorf:Tim Probe', opp: 'x:TSV Pokalstadt', points: 50, played_at: '2026-12-04T15:00:00Z' }),
    Object.assign({}, base, { uid: 'testgast00003', player: 'gast:vfr:<img src=x onerror=alert(1)>', opp: 'spiegel', points: 999, played_at: '2026-12-03T15:00:00Z' })
  ];
  await p.route(/rest\/v1\/spiele\?select=uid/, async r => { const res = await r.fetch(); const d = await res.json(); return r.fulfill({ response: res, body: JSON.stringify(extra.concat(d)) }); });
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  const list = await p.evaluate(() => import('./js/services/api.js').then(a => a.loadGames(true).then(() => a.games.list.filter(g => g.uid.startsWith('testgast')).map(g => g.player + ' vs ' + g.opp))));
  console.log('Geladen:', list.join(' | '));
  await c('[data-tb="hof"]'); await p.waitForTimeout(1200);
  console.log('Ranking zeigt Mayer:', await p.evaluate(() => document.body.innerText.includes('Salomon Mayer') || document.body.innerText.includes('Mayer')));
  await c('[data-tb="kader"]'); await p.waitForTimeout(800);
  console.log('Kader zeigt Mayer:', await p.evaluate(() => document.getElementById('kaderBody').innerText.includes('Mayer')));
  await c('[data-tb="start"]'); await p.waitForTimeout(600); await c('[data-st="new"]'); await p.waitForTimeout(800);
  /* Bekannte Gäste stehen ohne „Gast“ ganz normal bei ihrer Mannschaft */
  console.log('Auswahl:', await p.evaluate(() => [...document.querySelectorAll('#setupBody .grp')].map(g => g.innerText.trim() + ': ' + [...g.nextElementSibling.querySelectorAll('.prow b')].map(b => b.innerText.trim()).filter(n => /Mayer|Traub|Probe/.test(n)).join(', ')).filter(x => !x.endsWith(': ')).join(' | ')));
  console.log('„Gast“-Etikett irgendwo:', await p.evaluate(() => [...document.querySelectorAll('.tag')].some(x => /Gast/.test(x.textContent))));
  /* Mayer wählen → Gegnerauswahl zeigt den eigenen Gegner aus dem früheren Spiel */
  await c('[data-pick="p:gast:vfr:Salomon Mayer"]'); await p.waitForTimeout(400);
  if (await p.$('[data-pick="manual-opp"]')) { await c('[data-pick="manual-opp"]'); await p.waitForTimeout(300); }
  console.log('Eigener Gegner wählbar:', await p.$$eval('[data-pick="o:x:TSV Pokalstadt"]', e => e.length) === 1);
  /* Neuer Gast bei einem ganz neuen Verein */
  await c('[data-pick="add-guest"]'); await p.waitForTimeout(300);
  console.log('Knopf:', await p.$eval('#guestForm .fl', e => e.textContent));
  await p.fill('#guestForm [name="name"]', 'Neu Gast'); await p.selectOption('#guestForm [name="club"]', '__new'); await p.waitForTimeout(300);
  await p.fill('#guestForm [name="cname"]', 'FC Irgendwo'); await p.evaluate(() => document.getElementById('guestForm').requestSubmit()); await p.waitForTimeout(800);
  console.log('Neuer Gast:', await p.evaluate(() => import('./js/data/players.js').then(m => { const id = 'gast:x:FC Irgendwo:Neu Gast'; return m.PL[id] ? m.PL[id].n + ' / Verein ' + m.PL[id].c : 'fehlt'; })));
  await p.screenshot({ path: 'out/gastspieler.png', fullPage: true });
  console.log('Fehler:', t.errs.length ? t.errs : 'keine'); await t.b.close();
})();
