// Verlauf aller Buchungen im Admin-Bereich (Daten vorgetäuscht)
const L = require('./lib.js');
(async () => {
  const t = await L.setup(); const { p, c } = t;
  const z = (h, m) => new Date(2026, 11, 3, h, m).toISOString();
  const rows = [
    { id: 9, zeit: z(16, 50), art: 'save', name: 'Niklas Collin', punkte: 135, minute: 92, label: 'Gespeichert' },
    { id: 8, zeit: z(16, 49), art: 'end', name: 'SC Fornsbach – Großerlach' },
    { id: 7, zeit: z(16, 20), art: 'fix', name: 'Niklas Collin', punkte: -1, label: 'Ballverlust', minute: 60, info: 'entfernt' },
    { id: 6, zeit: z(15, 58), art: 'move', name: 'Alexander Collin', punkte: 1, label: 'Ecke rausgeholt', minute: 41, info: 'von Niklas Collin' },
    { id: 5, zeit: z(15, 57), art: 'add', name: 'Niklas Collin', punkte: 90, label: 'Tor', minute: 41 },
    { id: 4, zeit: z(15, 50), art: 'del', name: 'Alexander Collin', punkte: -1, label: 'Ballverlust', minute: 33 },
    { id: 3, zeit: z(15, 49), art: 'add', name: 'Alexander Collin', punkte: -1, label: 'Ballverlust', minute: 33 },
    { id: 2, zeit: z(15, 39), art: 'add', name: 'Niklas Collin', punkte: 2, label: 'Pass vorderes Drittel', minute: 23 },
    { id: 1, zeit: z(15, 16), art: 'start', name: 'SC Fornsbach – Großerlach' }
  ];
  await p.route(/supabase\.co/, r => { const u = r.request().url();
    if (u.includes('rpc/is_admin')) return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' });
    if (u.includes('/auth/v1/') || u.includes('spieler_konten') || u.includes('rpc/traffic')) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    if (u.includes('/rest/v1/buchungen')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(u.includes('id=lt') ? [] : rows) });
    if (r.request().method() !== 'GET') return r.fulfill({ status: 201, body: '[]' });
    return r.continue(); });
  await p.evaluate(() => localStorage.setItem('kl-auth-v1', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Date.now() + 3600e3, user: { id: 'u1', email: 'admin@example.org' } })));
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  await c('[data-tb="me"]'); await p.waitForTimeout(1200);
  console.log('Knopf Verlauf:', await p.$$eval('[data-adm="journal"]', e => e.length));
  await c('[data-adm="journal"]'); await p.waitForTimeout(800);
  console.log('Zeilen:', await p.$$eval('.jr li', e => e.length), '|', await p.$$eval('.jr li', e => e.slice(3, 7).map(x => x.innerText.replace(/\s+/g, ' ')).join(' || ')));
  await p.screenshot({ path: 'out/verlauf.png' });
  await c('[data-jr="back"]'); await p.waitForTimeout(400);
  console.log('Zurück im Admin:', await p.$$eval('[data-adm="journal"]', e => e.length) === 1);
  console.log('Fehler:', t.errs.length ? t.errs : 'keine'); await t.b.close();
})();
