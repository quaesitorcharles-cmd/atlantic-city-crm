// Pruebas de INTEGRACIÓN: prueban la API completa (rutas + reglas + MySQL)
// sobre una base de datos de prueba separada (atlantic_city_test).
process.env.DB_NAME = 'atlantic_city_test';
process.env.JWT_SECRET = 'secreto-de-pruebas';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { inicializar } = require('../../scripts/init-db');

let app;
let pool;
const tokens = {};

async function login(correo) {
  const r = await request(app).post('/api/auth/login').send({ correo, clave: 'Atlantic2026!' });
  assert.equal(r.status, 200, `login de ${correo}`);
  return r.body.token;
}

test.before(async () => {
  await inicializar('atlantic_city_test');   // base limpia en cada ejecución
  app = require('../../src/app');
  pool = require('../../src/config/db').pool;
  for (const rol of ['admin', 'marketing', 'atencion', 'operaciones', 'gerencia']) {
    tokens[rol] = await login(`${rol}@atlanticcity.test`);
  }
});

test.after(async () => { await pool.end(); });

test('PI-01 sin sesión la API responde 401 y con clave errada no inicia sesión', async () => {
  assert.equal((await request(app).get('/api/clientes')).status, 401);
  const r = await request(app).post('/api/auth/login').send({ correo: 'admin@atlanticcity.test', clave: 'mala' });
  assert.equal(r.status, 401);
  assert.equal(r.body.error, 'Correo o contraseña incorrectos');
});

test('PI-02 un rol sin permiso recibe 403 (gerencia no registra clientes)', async () => {
  const r = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.gerencia}`).send({});
  assert.equal(r.status, 403);
});

test('PI-03 registra un cliente y rechaza el mismo documento o correo (RF-01, RF-02)', async () => {
  const nuevo = {
    tipo_documento: 'DNI', numero_documento: '70112233', nombres: 'Carla', apellidos: 'Mendoza Ríos',
    correo: 'Carla.Mendoza@Correo.test', telefono: '987654321', fecha_nacimiento: '1995-03-14',
    consentimiento_datos: true, consentimiento_marketing: true
  };
  const r1 = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.operaciones}`).send(nuevo);
  assert.equal(r1.status, 201);
  assert.equal(r1.body.correo, 'carla.mendoza@correo.test');

  const r2 = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.atencion}`)
    .send({ ...nuevo, numero_documento: '7011-2233', correo: 'otro@correo.test' });
  assert.equal(r2.status, 409);

  const r3 = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.atencion}`)
    .send({ ...nuevo, numero_documento: '70999999', correo: ' carla.mendoza@correo.TEST ' });
  assert.equal(r3.status, 409);
});

test('PI-04 avisa posible duplicado (mismo nombre y fecha) y permite confirmarlo', async () => {
  const base = {
    tipo_documento: 'DNI', numero_documento: '70445566', nombres: 'Raúl', apellidos: 'Paredes Soto',
    fecha_nacimiento: '1988-08-08', consentimiento_datos: true
  };
  const a = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.operaciones}`).send(base);
  assert.equal(a.status, 201);
  const parecido = { ...base, numero_documento: '70445567', nombres: 'RAUL', apellidos: 'Paredes  Soto' };
  const b = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.operaciones}`).send(parecido);
  assert.equal(b.status, 409);
  assert.equal(b.body.detalle.parecidos.length, 1);
  const c = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.operaciones}`)
    .send({ ...parecido, confirmar_duplicado: true });
  assert.equal(c.status, 201);
});

test('PI-05 valida datos inválidos con 400 y mensajes claros', async () => {
  const r = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.operaciones}`)
    .send({ tipo_documento: 'DNI', numero_documento: '12', nombres: '', apellidos: 'X' });
  assert.equal(r.status, 400);
  assert.ok(r.body.detalle.includes('El DNI debe tener 8 dígitos'));
});

test('PI-06 registrar visitas y recalcular cambia el segmento (RF-03, RF-05)', async () => {
  const nuevo = await request(app).post('/api/clientes').set('Authorization', `Bearer ${tokens.operaciones}`)
    .send({ tipo_documento: 'DNI', numero_documento: '70778899', nombres: 'Elsa', apellidos: 'Torres', consentimiento_datos: true });
  const id = nuevo.body.id;
  let v;
  for (let i = 0; i < 4; i++) {
    v = await request(app).post(`/api/clientes/${id}/visitas`).set('Authorization', `Bearer ${tokens.operaciones}`)
      .send({ area: 'restaurante', monto: 120.5 });
    assert.equal(v.status, 201);
    assert.equal(v.body.segmento, i === 0 ? 'OCASIONAL' : i < 3 ? 'OCASIONAL' : 'FRECUENTE', `segmento tras ${i + 1} visita(s)`);
  }
  const rec = await request(app).post('/api/segmentos/recalcular').set('Authorization', `Bearer ${tokens.marketing}`);
  assert.equal(rec.status, 200);
  const perfil = await request(app).get(`/api/clientes/${id}`).set('Authorization', `Bearer ${tokens.atencion}`);
  assert.equal(perfil.body.segmento, 'FRECUENTE');
  assert.equal(perfil.body.actividad.visitas, 4);
  assert.equal(perfil.body.actividad.gasto, 482);
  assert.equal(perfil.body.actividad.areaPreferida, 'restaurante');
});

test('PI-07 la promoción solo llega a clientes con consentimiento y no se duplica (RF-06, CU-07)', async () => {
  const segs = await request(app).get('/api/segmentos').set('Authorization', `Bearer ${tokens.marketing}`);
  const ocasional = segs.body.find(s => s.codigo === 'OCASIONAL');
  const crear = await request(app).post('/api/promociones').set('Authorization', `Bearer ${tokens.marketing}`).send({
    titulo: 'Vuelve al restaurante', descripcion: '15 % en tu próxima cena', segmento_id: ocasional.id,
    descuento: 15, fecha_inicio: '2026-12-01', fecha_fin: '2026-12-31'
  });
  assert.equal(crear.status, 201);
  const id = crear.body.id;

  const env1 = await request(app).post(`/api/promociones/${id}/enviar`).set('Authorization', `Bearer ${tokens.marketing}`);
  assert.equal(env1.status, 200);
  assert.equal(env1.body.enviados, ocasional.con_consentimiento);
  assert.equal(env1.body.enviados + env1.body.excluidos_sin_consentimiento, ocasional.clientes);

  const env2 = await request(app).post(`/api/promociones/${id}/enviar`).set('Authorization', `Bearer ${tokens.marketing}`);
  assert.equal(env2.body.enviados, 0, 'no se reenvía a quien ya la tiene');

  const [{ cliente_id }] = await pool.query('SELECT cliente_id FROM promocion_cliente WHERE promocion_id = ? LIMIT 1', [id])
    .then(([f]) => f);
  const uso = await request(app).post(`/api/promociones/${id}/uso`).set('Authorization', `Bearer ${tokens.operaciones}`).send({ cliente_id });
  assert.equal(uso.status, 200);
  const usoRepetido = await request(app).post(`/api/promociones/${id}/uso`).set('Authorization', `Bearer ${tokens.operaciones}`).send({ cliente_id });
  assert.equal(usoRepetido.status, 400);

  const lista = await request(app).get('/api/promociones').set('Authorization', `Bearer ${tokens.marketing}`);
  const p = lista.body.find(x => x.id === id);
  assert.equal(p.usados, 1);
  assert.equal(p.estado, 'enviada');
});

test('PI-08 incidencias: se crean con responsable y se cierran (RF-11)', async () => {
  const sin = await request(app).post('/api/incidencias').set('Authorization', `Bearer ${tokens.atencion}`)
    .send({ cliente_id: 1, tipo: 'queja', descripcion: 'Prueba' });
  assert.equal(sin.status, 400);
  const r = await request(app).post('/api/incidencias').set('Authorization', `Bearer ${tokens.atencion}`)
    .send({ cliente_id: 1, tipo: 'queja', descripcion: 'Cobro duplicado en el restaurante', responsable_id: 3 });
  assert.equal(r.status, 201);
  const cerrar = await request(app).patch(`/api/incidencias/${r.body.id}`).set('Authorization', `Bearer ${tokens.atencion}`)
    .send({ estado: 'cerrada' });
  assert.equal(cerrar.status, 200);
  assert.equal(cerrar.body.estado, 'cerrada');
  assert.ok(cerrar.body.cerrada_en);
});

test('PI-09 el dashboard devuelve indicadores coherentes con la base (RF-08, RF-09)', async () => {
  const r = await request(app).get('/api/reportes/resumen').set('Authorization', `Bearer ${tokens.gerencia}`);
  assert.equal(r.status, 200);
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM cliente');
  assert.equal(r.body.totales.clientes, total);
  const sumaSegmentos = r.body.porSegmento.reduce((s, x) => s + x.clientes, 0);
  assert.equal(sumaSegmentos, total, 'cada cliente pertenece a un solo segmento');
  assert.equal(r.body.porSegmento.length, 4);
  const prohibido = await request(app).get('/api/reportes/resumen').set('Authorization', `Bearer ${tokens.operaciones}`);
  assert.equal(prohibido.status, 403);
});

// ----- Entrega definitiva -----
const ExcelJS = require('exceljs');
const auth = rol => ({ Authorization: `Bearer ${tokens[rol]}` });

test('PI-10 edita un cliente y no permite usar el documento de otro (RF-01)', async () => {
  const lista = await request(app).get('/api/clientes').set(auth('atencion'));
  const [a, b] = lista.body;
  const perfil = (await request(app).get(`/api/clientes/${a.id}`).set(auth('atencion'))).body;
  const datos = {
    tipo_documento: perfil.tipo_documento, numero_documento: perfil.numero_documento, nombres: perfil.nombres,
    apellidos: perfil.apellidos, correo: perfil.correo, telefono: '999888777', fecha_nacimiento: perfil.fecha_nacimiento,
    consentimiento_datos: true, consentimiento_marketing: !perfil.consentimiento_marketing
  };
  const ok = await request(app).put(`/api/clientes/${a.id}`).set(auth('atencion')).send(datos);
  assert.equal(ok.status, 200);
  const despues = (await request(app).get(`/api/clientes/${a.id}`).set(auth('atencion'))).body;
  assert.equal(despues.telefono, '999888777');
  assert.equal(despues.consentimiento_marketing, datos.consentimiento_marketing ? 1 : 0);
  const choque = await request(app).put(`/api/clientes/${a.id}`).set(auth('atencion'))
    .send({ ...datos, tipo_documento: b.tipo_documento, numero_documento: b.numero_documento });
  assert.equal(choque.status, 409);
  const sinPermiso = await request(app).put(`/api/clientes/${a.id}`).set(auth('gerencia')).send(datos);
  assert.equal(sinPermiso.status, 403);
});

test('PI-11 calcula el área preferida y la promoción de un área solo llega a ese público (RF-05, RF-06)', async () => {
  const nuevo = await request(app).post('/api/clientes').set(auth('operaciones')).send({
    tipo_documento: 'DNI', numero_documento: '70121212', nombres: 'Iván', apellidos: 'Salas Vega',
    consentimiento_datos: true, consentimiento_marketing: true
  });
  const id = nuevo.body.id;
  for (const area of ['hotel', 'hotel', 'casino']) {
    await request(app).post(`/api/clientes/${id}/visitas`).set(auth('operaciones')).send({ area, monto: 200 });
  }
  const perfil = (await request(app).get(`/api/clientes/${id}`).set(auth('atencion'))).body;
  assert.equal(perfil.area_preferida, 'hotel');
  assert.equal(perfil.segmento, 'OCASIONAL');
  assert.equal(perfil.sugerencia.area, 'hotel', 'el perfil muestra una promoción sugerida para el cliente');

  const filtrados = await request(app).get('/api/clientes?segmento=OCASIONAL&area=hotel').set(auth('marketing'));
  assert.ok(filtrados.body.length >= 1);
  assert.ok(filtrados.body.every(c => c.segmento === 'OCASIONAL' && c.area_preferida === 'hotel'));

  const segs = (await request(app).get('/api/segmentos').set(auth('marketing'))).body;
  const ocasional = segs.find(s => s.codigo === 'OCASIONAL');
  const esperado = ocasional.por_area.hotel.con_consentimiento;
  const crear = await request(app).post('/api/promociones').set(auth('marketing')).send({
    titulo: 'Escapada al hotel', descripcion: '10 % en habitación', segmento_id: ocasional.id, area: 'hotel',
    descuento: 10, fecha_inicio: '2026-12-01', fecha_fin: '2026-12-31'
  });
  assert.equal(crear.status, 201);
  const env = await request(app).post(`/api/promociones/${crear.body.id}/enviar`).set(auth('marketing'));
  assert.equal(env.body.enviados, esperado);
  const [filas] = await pool.query(
    `SELECT c.area_preferida FROM promocion_cliente pc JOIN cliente c ON c.id = pc.cliente_id WHERE pc.promocion_id = ?`,
    [crear.body.id]);
  assert.ok(filas.every(f => f.area_preferida === 'hotel'), 'nadie de otra área la recibió');
  const mala = await request(app).post('/api/promociones').set(auth('marketing')).send({
    titulo: 'X', descripcion: 'X', segmento_id: ocasional.id, area: 'piscina', descuento: 10, fecha_inicio: '2026-12-01', fecha_fin: '2026-12-02'
  });
  assert.equal(mala.status, 400);
});

test('PI-12 sugiere promociones según los datos y deja de sugerir las ya creadas (RF-07)', async () => {
  const antes = await request(app).get('/api/promociones/sugeridas').set(auth('marketing'));
  assert.equal(antes.status, 200);
  assert.ok(antes.body.length > 0);
  for (const s of antes.body) {
    assert.ok(s.alcance > 0 && s.segmento_id && s.titulo && s.descuento > 0);
  }
  const elegida = antes.body[0];
  await request(app).post('/api/promociones').set(auth('marketing')).send({
    titulo: elegida.titulo, descripcion: elegida.descripcion, segmento_id: elegida.segmento_id, area: elegida.area,
    descuento: elegida.descuento, fecha_inicio: '2026-12-01', fecha_fin: '2099-12-31'
  });
  const despues = await request(app).get('/api/promociones/sugeridas').set(auth('marketing'));
  assert.ok(!despues.body.some(s => s.segmento === elegida.segmento && s.area === elegida.area));
  assert.equal((await request(app).get('/api/promociones/sugeridas').set(auth('operaciones'))).status, 403);
});

test('PI-13 el resumen acepta un rango de fechas, lista a los clientes más activos y rechaza rangos inválidos (RF-08)', async () => {
  const r = await request(app).get('/api/reportes/resumen?desde=2020-01-01&hasta=2020-01-31').set(auth('gerencia'));
  assert.equal(r.status, 200);
  assert.equal(r.body.totales.visitas, 0, 'no hay visitas en 2020');
  assert.equal(r.body.topClientes.length, 0);
  const normal = await request(app).get('/api/reportes/resumen').set(auth('gerencia'));
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM visita WHERE fecha >= ? AND fecha < DATE_ADD(?, INTERVAL 1 DAY)',
    [normal.body.rango.desde, normal.body.rango.hasta]);
  assert.equal(normal.body.totales.visitas, n);
  assert.ok(normal.body.topClientes.length <= 10);
  const visitas = normal.body.topClientes.map(c => c.visitas);
  assert.deepEqual(visitas, [...visitas].sort((x, y) => y - x), 'ordenados de mayor a menor');
  const mal = await request(app).get('/api/reportes/resumen?desde=2026-12-31&hasta=2026-01-01').set(auth('gerencia'));
  assert.equal(mal.status, 400);
});

test('PI-14 exporta reportes a Excel con los mismos datos de la base (RF-08)', async () => {
  const leer = async r => {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(r.body);
    return libro.worksheets[0];
  };
  const binario = (res, cb) => { const d = []; res.on('data', c => d.push(c)); res.on('end', () => cb(null, Buffer.concat(d))); };
  const r = await request(app).get('/api/reportes/excel?tipo=clientes').set(auth('marketing')).buffer(true).parse(binario);
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /spreadsheetml/);
  const hoja = await leer(r);
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM cliente');
  assert.equal(hoja.rowCount - 5, total, 'una fila por cliente debajo de la cabecera');
  assert.equal(hoja.getRow(5).getCell(1).value, 'Apellidos');
  for (const tipo of ['visitas', 'promociones', 'incidencias']) {
    const x = await request(app).get(`/api/reportes/excel?tipo=${tipo}`).set(auth('gerencia')).buffer(true).parse(binario);
    assert.equal(x.status, 200, tipo);
  }
  assert.equal((await request(app).get('/api/reportes/excel?tipo=otro').set(auth('gerencia'))).status, 400);
  assert.equal((await request(app).get('/api/reportes/excel?tipo=clientes').set(auth('operaciones'))).status, 403);
});

test('PI-15 el admin crea, desactiva y reactiva usuarios; un usuario desactivado pierde el acceso al instante (RF-12)', async () => {
  const nuevo = { nombre: 'Sofía Prueba', correo: 'Sofia.Prueba@atlanticcity.test', rol: 'marketing', clave: 'Promo2026x' };
  assert.equal((await request(app).post('/api/usuarios').set(auth('marketing')).send(nuevo)).status, 403);
  const debil = await request(app).post('/api/usuarios').set(auth('admin')).send({ ...nuevo, clave: '123' });
  assert.equal(debil.status, 400);
  const c = await request(app).post('/api/usuarios').set(auth('admin')).send(nuevo);
  assert.equal(c.status, 201);
  assert.equal(c.body.correo, 'sofia.prueba@atlanticcity.test');
  assert.equal((await request(app).post('/api/usuarios').set(auth('admin')).send(nuevo)).status, 409);

  const login = await request(app).post('/api/auth/login').send({ correo: nuevo.correo, clave: nuevo.clave });
  assert.equal(login.status, 200);
  const tokenSofia = login.body.token;
  assert.equal((await request(app).get('/api/promociones').set('Authorization', `Bearer ${tokenSofia}`)).status, 200);

  const off = await request(app).patch(`/api/usuarios/${c.body.id}`).set(auth('admin')).send({ activo: false });
  assert.equal(off.body.activo, 0);
  assert.equal((await request(app).get('/api/promociones').set('Authorization', `Bearer ${tokenSofia}`)).status, 401,
    'su sesión abierta deja de funcionar');
  // Sustitutorio: con la clave correcta se informa que la cuenta está desactivada (observación del revisor externo)
  const loginOff = await request(app).post('/api/auth/login').send({ correo: nuevo.correo, clave: nuevo.clave });
  assert.equal(loginOff.status, 403);
  assert.equal(loginOff.body.error, 'Su usuario está desactivado. Consulte con TI');
  // con la clave errada sigue el mensaje genérico (no revela si la cuenta existe)
  assert.equal((await request(app).post('/api/auth/login').send({ correo: nuevo.correo, clave: 'mala-clave1' })).body.error,
    'Correo o contraseña incorrectos');
  const activos = (await request(app).get('/api/usuarios').set(auth('atencion'))).body;
  assert.ok(!activos.some(u => u.id === c.body.id), 'no aparece para asignar responsables');

  await request(app).patch(`/api/usuarios/${c.body.id}`).set(auth('admin')).send({ activo: true, rol: 'gerencia' });
  await request(app).put(`/api/usuarios/${c.body.id}/clave`).set(auth('admin')).send({ clave: 'Nueva2026x' });
  const otraVez = await request(app).post('/api/auth/login').send({ correo: nuevo.correo, clave: 'Nueva2026x' });
  assert.equal(otraVez.status, 200);
  assert.equal(otraVez.body.usuario.rol, 'gerencia');

  const [[admin]] = await pool.query("SELECT id FROM usuario WHERE correo = 'admin@atlanticcity.test'");
  const yo = await request(app).patch(`/api/usuarios/${admin.id}`).set(auth('admin')).send({ activo: false });
  assert.equal(yo.status, 400);
  const todos = (await request(app).get('/api/usuarios/admin').set(auth('admin'))).body;
  assert.ok(todos.length >= 6 && !('clave_hash' in todos[0]), 'nunca se devuelve la contraseña');
});

test('PI-16 tarea diaria: finaliza las promociones vencidas y avisa las que vencen pronto (RF-10)', async () => {
  const { finalizarVencidas } = require('../../src/servicios/segmentar');
  const segs = (await request(app).get('/api/segmentos').set(auth('marketing'))).body;
  const crear = async (titulo, inicio, fin) => (await request(app).post('/api/promociones').set(auth('marketing'))
    .send({ titulo, descripcion: 'prueba', segmento_id: segs[0].id, descuento: 5, fecha_inicio: inicio, fecha_fin: fin })).body.id;
  const [[{ hoy, en3, ayer }]] = await pool.query(
    "SELECT DATE_FORMAT(CURDATE(),'%Y-%m-%d') hoy, DATE_FORMAT(CURDATE() + INTERVAL 3 DAY,'%Y-%m-%d') en3, DATE_FORMAT(CURDATE() - INTERVAL 1 DAY,'%Y-%m-%d') ayer");
  const pronto = await crear('Vence en 3 días', hoy, en3);
  const vencida = await crear('Venció ayer', '2026-01-01', ayer);
  const avisos = (await request(app).get('/api/promociones/avisos').set(auth('marketing'))).body;
  assert.ok(avisos.some(a => a.id === pronto && a.dias_restantes === 3));
  assert.ok(!avisos.some(a => a.id === vencida));
  assert.ok(await finalizarVencidas() >= 1);
  const [[p]] = await pool.query('SELECT estado FROM promocion WHERE id = ?', [vencida]);
  assert.equal(p.estado, 'finalizada');
  const [[q]] = await pool.query('SELECT estado FROM promocion WHERE id = ?', [pronto]);
  assert.notEqual(q.estado, 'finalizada', 'la que aún está vigente no se finaliza');
  assert.equal((await request(app).get('/api/promociones/avisos').set(auth('atencion'))).status, 403);
});
