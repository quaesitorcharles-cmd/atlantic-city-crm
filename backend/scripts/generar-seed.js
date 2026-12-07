// Genera database/seed.sql con datos FICTICIOS de prueba (no son clientes reales).
// Uso: npm run seed:generate
// Los datos salen siempre iguales (generador con semilla fija) y las fechas son
// relativas a NOW(), así la segmentación funciona en cualquier fecha.
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

// Generador pseudoaleatorio con semilla (resultados repetibles)
let semilla = 20261124;
function azar() {
  semilla = (semilla * 1103515245 + 12345) % 2147483648;
  return semilla / 2147483648;
}
const entre = (min, max) => Math.floor(azar() * (max - min + 1)) + min;
const elegir = lista => lista[entre(0, lista.length - 1)];
const sql = v => (v === null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

const CLAVE_DEMO = 'Atlantic2026!';
const hash = bcrypt.hashSync(CLAVE_DEMO, 10);

const usuarios = [
  ['Administrador TI', 'admin@atlanticcity.test', 'admin'],
  ['Lucía Marketing', 'marketing@atlanticcity.test', 'marketing'],
  ['Pedro Atención', 'atencion@atlanticcity.test', 'atencion'],
  ['Rosa Operaciones', 'operaciones@atlanticcity.test', 'operaciones'],
  ['Jorge Gerencia', 'gerencia@atlanticcity.test', 'gerencia']
];

const segmentos = [
  ['VIP', 'VIP', '8 o más visitas y S/ 5,000 o más de gasto en los últimos 90 días'],
  ['FRECUENTE', 'Frecuente', '4 o más visitas en los últimos 90 días'],
  ['OCASIONAL', 'Ocasional', 'De 1 a 3 visitas en los últimos 90 días'],
  ['INACTIVO', 'Inactivo', 'Sin visitas en los últimos 90 días']
];

const nombres = ['Ana', 'Luis', 'María', 'Jorge', 'Carmen', 'Diego', 'Rosa', 'Andrés', 'Lucía', 'Miguel',
  'Patricia', 'Raúl', 'Elena', 'Víctor', 'Sofía', 'Hugo', 'Valeria', 'Óscar', 'Gabriela', 'Renzo'];
const apellidos = ['Quispe', 'Flores', 'Sánchez', 'Rojas', 'Díaz', 'Torres', 'Ramírez', 'Castillo', 'Vargas',
  'Mendoza', 'Chávez', 'Gutiérrez', 'Paredes', 'Salazar', 'Huamán', 'Ríos', 'Navarro', 'Cárdenas'];
const areas = ['casino', 'hotel', 'restaurante', 'espectaculos'];
const montoPorArea = { casino: [150, 900], hotel: [300, 1200], restaurante: [60, 350], espectaculos: [80, 400] };

// Perfil de actividad de cada cliente ficticio: [visitas recientes, visitas antiguas, multiplicador de gasto]
const perfiles = [
  ...Array(4).fill('vip'), ...Array(8).fill('frecuente'), ...Array(12).fill('ocasional'), ...Array(6).fill('inactivo')
];

const lineas = [];
lineas.push('-- Datos FICTICIOS de prueba generados por scripts/generar-seed.js');
lineas.push(`-- Contraseña de todos los usuarios de prueba: ${CLAVE_DEMO}`);
lineas.push('USE atlantic_city;');
lineas.push('');
lineas.push('INSERT INTO usuario (nombre, correo, clave_hash, rol) VALUES');
lineas.push(usuarios.map(u => `  (${sql(u[0])}, ${sql(u[1])}, ${sql(hash)}, ${sql(u[2])})`).join(',\n') + ';');
lineas.push('');
lineas.push('INSERT INTO segmento (codigo, nombre, descripcion) VALUES');
lineas.push(segmentos.map(s => `  (${s.map(sql).join(', ')})`).join(',\n') + ';');
lineas.push('');

const clientes = [];
const visitas = [];
perfiles.forEach((perfil, i) => {
  const id = i + 1;
  const nom = nombres[i % nombres.length];
  const ape1 = elegir(apellidos);
  const ape2 = elegir(apellidos);
  const correo = `${nom}.${ape1}${id}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() + '@correo.test';
  const dni = String(40000000 + entre(100000, 9999999));
  const nacimiento = `${entre(1965, 2004)}-${String(entre(1, 12)).padStart(2, '0')}-${String(entre(1, 28)).padStart(2, '0')}`;
  const marketing = azar() < 0.75 ? 1 : 0;
  clientes.push(`  ('DNI', ${sql(dni)}, ${sql(nom)}, ${sql(ape1 + ' ' + ape2)}, ${sql(correo)}, ${sql('9' + entre(10000000, 99999999))}, ${sql(nacimiento)}, 1, ${marketing}, 4, 4)`);

  let recientes, antiguas, gastoExtra;
  if (perfil === 'vip') { recientes = entre(9, 14); antiguas = entre(2, 5); gastoExtra = 2; }
  if (perfil === 'frecuente') { recientes = entre(4, 7); antiguas = entre(1, 4); gastoExtra = 1; }
  if (perfil === 'ocasional') { recientes = entre(1, 3); antiguas = entre(0, 3); gastoExtra = 1; }
  if (perfil === 'inactivo') { recientes = 0; antiguas = entre(1, 4); gastoExtra = 1; }

  const preferida = elegir(areas);
  const agregar = (diasMin, diasMax) => {
    const area = azar() < 0.6 ? preferida : elegir(areas);
    const [a, b] = montoPorArea[area];
    const monto = (entre(a, b) * gastoExtra).toFixed(2);
    visitas.push(`  (${id}, NOW() - INTERVAL ${entre(diasMin, diasMax)} DAY - INTERVAL ${entre(0, 600)} MINUTE, ${sql(area)}, ${monto}, 4)`);
  };
  for (let k = 0; k < recientes; k++) agregar(1, 85);
  for (let k = 0; k < antiguas; k++) agregar(100, 300);
});

lineas.push('-- 30 clientes ficticios (segmento inicial INACTIVO; se recalcula al iniciar el servidor)');
lineas.push('INSERT INTO cliente (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, fecha_nacimiento, consentimiento_datos, consentimiento_marketing, segmento_id, creado_por) VALUES');
lineas.push(clientes.join(',\n') + ';');
lineas.push('');
lineas.push(`-- ${visitas.length} visitas ficticias`);
lineas.push('INSERT INTO visita (cliente_id, fecha, area, monto, registrado_por) VALUES');
lineas.push(visitas.join(',\n') + ';');
lineas.push('');
lineas.push('-- Incidencias de ejemplo');
lineas.push('INSERT INTO incidencia (cliente_id, tipo, descripcion, estado, responsable_id) VALUES');
lineas.push([
  "  (3, 'queja', 'El cliente indica que no recibió los puntos de su última visita al casino.', 'abierta', 3)",
  "  (7, 'solicitud', 'Solicita actualizar su número de teléfono y correo.', 'en_proceso', 3)",
  "  (12, 'queja', 'Demora de 40 minutos en el check-in del hotel.', 'abierta', 3)"
].join(',\n') + ';');
lineas.push('');

// Promociones pasadas (ya finalizadas) para tener historial de efectividad en el dashboard.
// Solo se envían a clientes con consentimiento de marketing; algunos la usaron.
lineas.push('-- Promociones pasadas (finalizadas) con sus envíos y usos');
lineas.push('INSERT INTO promocion (titulo, descripcion, segmento_id, area, descuento, fecha_inicio, fecha_fin, estado, creado_por, creado_en) VALUES');
lineas.push([
  "  ('Noche de casino de octubre', '20 % de descuento en fichas de juego', 1, 'casino', 20, CURDATE() - INTERVAL 60 DAY, CURDATE() - INTERVAL 31 DAY, 'finalizada', 2, NOW() - INTERVAL 61 DAY)",
  "  ('Cena de aniversario', '15 % de descuento en el consumo del restaurante', 2, 'restaurante', 15, CURDATE() - INTERVAL 50 DAY, CURDATE() - INTERVAL 21 DAY, 'finalizada', 2, NOW() - INTERVAL 51 DAY)",
  "  ('Vuelve en noviembre', '25 % de descuento en tu próxima visita', 4, NULL, 25, CURDATE() - INTERVAL 45 DAY, CURDATE() - INTERVAL 16 DAY, 'finalizada', 2, NOW() - INTERVAL 46 DAY)"
].join(',\n') + ';');
lineas.push('INSERT INTO promocion_cliente (promocion_id, cliente_id, enviado_en, usado_en)');
lineas.push('  SELECT 1, id, NOW() - INTERVAL 60 DAY, IF(MOD(id, 2) = 0, NOW() - INTERVAL 40 DAY, NULL) FROM cliente WHERE consentimiento_marketing = 1 AND id <= 10;');
lineas.push('INSERT INTO promocion_cliente (promocion_id, cliente_id, enviado_en, usado_en)');
lineas.push('  SELECT 2, id, NOW() - INTERVAL 50 DAY, IF(MOD(id, 3) = 0, NOW() - INTERVAL 30 DAY, NULL) FROM cliente WHERE consentimiento_marketing = 1 AND id BETWEEN 6 AND 20;');
lineas.push('INSERT INTO promocion_cliente (promocion_id, cliente_id, enviado_en, usado_en)');
lineas.push('  SELECT 3, id, NOW() - INTERVAL 45 DAY, IF(MOD(id, 5) = 0, NOW() - INTERVAL 25 DAY, NULL) FROM cliente WHERE consentimiento_marketing = 1 AND id >= 21;');
lineas.push('');

const destino = path.join(__dirname, '..', '..', 'database', 'seed.sql');
fs.writeFileSync(destino, lineas.join('\n'), 'utf8');
console.log(`seed.sql generado: ${clientes.length} clientes, ${visitas.length} visitas -> ${destino}`);
