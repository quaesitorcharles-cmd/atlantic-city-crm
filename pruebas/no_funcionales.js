// Pruebas NO FUNCIONALES (NF-01 a NF-07) contra el sistema en ejecución (http://localhost:3000)
// y consultas directas a MySQL. Uso: node no_funcionales.js
const mysql = require('../backend/node_modules/mysql2/promise');
const URL = 'http://localhost:3000/api';
const res = [];
const anotar = (id, ok, detalle) => { res.push({ id, ok, detalle }); console.log(id, ok ? 'Aprobado' : 'FALLIDO', '·', detalle); };

async function login(correo) {
  const r = await fetch(`${URL}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo, clave: 'Atlantic2026!' }) });
  return (await r.json()).token;
}

(async () => {
  const db = await mysql.createConnection({ host: '127.0.0.1', user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', database: 'atlantic_city' });
  const token = await login('atencion@atlanticcity.test');
  const tokenAdmin = await login('admin@atlanticcity.test');
  const h = t => ({ Authorization: `Bearer ${t}` });

  // NF-01: 50 usuarios simultáneos, 10 peticiones cada uno (lista, perfil 360°, resumen del dashboard)
  const tiempos = []; let errores = 0;
  const rutas = ['/clientes', '/clientes/5', '/reportes/resumen', '/clientes?buscar=Flores', '/clientes/12'];
  const usuario = async () => {
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now();
      const r = await fetch(URL + rutas[i % rutas.length], { headers: h(token) });
      await r.arrayBuffer();
      tiempos.push(performance.now() - t0);
      if (!r.ok) errores++;
    }
  };
  const inicio = performance.now();
  await Promise.all(Array.from({ length: 50 }, usuario));
  const total = performance.now() - inicio;
  tiempos.sort((a, b) => a - b);
  const p95 = tiempos[Math.floor(tiempos.length * 0.95)];
  const max = tiempos[tiempos.length - 1];
  anotar('NF-01', errores === 0 && max < 2000,
    `${tiempos.length} peticiones, ${errores} errores; promedio ${(tiempos.reduce((s, x) => s + x, 0) / tiempos.length).toFixed(0)} ms, p95 ${p95.toFixed(0)} ms, máximo ${max.toFixed(0)} ms (meta < 2000 ms); duración total ${(total / 1000).toFixed(1)} s`);

  // NF-02: contraseñas con hash bcrypt
  const [us] = await db.query('SELECT clave_hash FROM usuario');
  const bcrypt = us.filter(u => /^\$2[aby]\$10\$/.test(u.clave_hash)).length;
  anotar('NF-02', bcrypt === us.length, `${bcrypt} de ${us.length} usuarios con hash bcrypt`);

  // NF-03: inyección SQL en la búsqueda
  const iny = await (await fetch(`${URL}/clientes?buscar=${encodeURIComponent("' OR '1'='1")}`, { headers: h(token) })).json();
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM cliente');
  anotar('NF-03', Array.isArray(iny) && iny.length === 0, `buscar ' OR '1'='1 devuelve ${iny.length} resultados (hay ${n} clientes)`);

  // NF-04 y NF-05: restricciones de la base
  try { await db.query("INSERT INTO cliente (tipo_documento, numero_documento, nombres, apellidos, consentimiento_datos) SELECT tipo_documento, numero_documento, 'X', 'Y', 1 FROM cliente LIMIT 1"); anotar('NF-04', false, 'aceptó un documento repetido'); }
  catch (e) { anotar('NF-04', /uq_cliente_documento/.test(e.message), `rechazado: ${e.code} (${(e.message.match(/key '([^']+)'/) || [])[1]})`); }
  try { await db.query("INSERT INTO visita (cliente_id, fecha, area, monto) VALUES (1, NOW(), 'casino', -10)"); anotar('NF-05', false, 'aceptó monto negativo'); }
  catch (e) { anotar('NF-05', /check/i.test(e.message), `rechazado: ${e.code}`); }

  // NF-06: token alterado
  const alterado = token.slice(0, -3) + (token.endsWith('abc') ? 'xyz' : 'abc');
  const r6 = await fetch(`${URL}/clientes`, { headers: h(alterado) });
  anotar('NF-06', r6.status === 401, `token alterado → ${r6.status}`);

  // NF-07: ninguna respuesta incluye contraseñas ni hashes
  const respuestas = await Promise.all(['/clientes', '/clientes/1', '/usuarios', '/usuarios/admin', '/reportes/resumen', '/incidencias']
    .map(async r => JSON.stringify(await (await fetch(URL + r, { headers: h(tokenAdmin) })).json())));
  const fuga = respuestas.some(t => /clave|\$2[aby]\$/.test(t));
  anotar('NF-07', !fuga, `6 rutas revisadas (incluida la lista de usuarios del admin): ${fuga ? 'aparece la contraseña' : 'ninguna incluye la contraseña ni su hash'}`);

  await db.end();
  require('fs').mkdirSync(__dirname + '/resultados', { recursive: true });
  require('fs').writeFileSync(__dirname + '/resultados/no_funcionales.json', JSON.stringify(res, null, 1));
  process.exit(res.every(x => x.ok) ? 0 : 1);
})();
