// Pruebas UNITARIAS: verifican cada regla de negocio por separado, sin base de datos.
const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizarDocumento, normalizarCorreo, normalizarNombre, esPosibleDuplicado } = require('../../src/reglas/duplicados');
const { calcularSegmento, resumirActividad, elegirAreaPreferida } = require('../../src/reglas/segmentacion');
const { filtrarDestinatarios, calcularEfectividad, sugerirPromociones, armarSugerencia, promocionesPorVencer } = require('../../src/reglas/promociones');
const { resolverRango, ordenarPorExito } = require('../../src/reglas/reportes');
const { validarUsuario, validarClave, cambioSobreSiMismo } = require('../../src/reglas/usuarios');
const { validarCliente, validarVisita, validarPromocion } = require('../../src/reglas/validaciones');

test('PU-01 normaliza documento, correo y nombre', () => {
  assert.equal(normalizarDocumento(' 4512-3378 '), '45123378');
  assert.equal(normalizarCorreo('  Ana.Quispe@Correo.TEST '), 'ana.quispe@correo.test');
  assert.equal(normalizarCorreo('   '), null);
  assert.equal(normalizarNombre('  José   Pérez '), 'JOSE PEREZ');
});

test('PU-02 detecta posible duplicado por nombre y fecha de nacimiento', () => {
  const a = { nombres: 'José', apellidos: 'Pérez Ríos', fecha_nacimiento: '1990-05-10' };
  const b = { nombres: 'JOSE', apellidos: 'Perez  Rios', fecha_nacimiento: '1990-05-10' };
  const c = { nombres: 'José', apellidos: 'Pérez Ríos', fecha_nacimiento: '1991-05-10' };
  assert.equal(esPosibleDuplicado(a, b), true);
  assert.equal(esPosibleDuplicado(a, c), false);
  assert.equal(esPosibleDuplicado(a, { ...b, fecha_nacimiento: null }), false);
});

test('PU-03 calcula el segmento según visitas y gasto (incluye límites)', () => {
  assert.equal(calcularSegmento({ visitas: 8, gasto: 5000 }), 'VIP');
  assert.equal(calcularSegmento({ visitas: 8, gasto: 4999.99 }), 'FRECUENTE');
  assert.equal(calcularSegmento({ visitas: 4, gasto: 100 }), 'FRECUENTE');
  assert.equal(calcularSegmento({ visitas: 3, gasto: 9000 }), 'OCASIONAL');
  assert.equal(calcularSegmento({ visitas: 1, gasto: 0 }), 'OCASIONAL');
  assert.equal(calcularSegmento({ visitas: 0, gasto: 0 }), 'INACTIVO');
});

test('PU-04 resume solo la actividad de los últimos 90 días', () => {
  const hoy = new Date('2026-11-24T12:00:00');
  const visitas = [
    { fecha: '2026-11-20 10:00:00', area: 'casino', monto: 300 },
    { fecha: '2026-10-01 10:00:00', area: 'casino', monto: 200 },
    { fecha: '2026-09-15 10:00:00', area: 'hotel', monto: 500 },
    { fecha: '2026-05-01 10:00:00', area: 'hotel', monto: 9999 } // fuera de la ventana
  ];
  assert.deepEqual(resumirActividad(visitas, hoy), { visitas: 3, gasto: 1000, areaPreferida: 'casino' });
});

test('PU-05 la promoción excluye clientes sin consentimiento y a quienes ya la recibieron', () => {
  const clientes = [
    { id: 1, consentimiento_marketing: 1 },
    { id: 2, consentimiento_marketing: 0 },
    { id: 3, consentimiento_marketing: 1 }
  ];
  assert.deepEqual(filtrarDestinatarios(clientes, [3]).map(c => c.id), [1]);
  assert.equal(calcularEfectividad(8, 2), 25);
  assert.equal(calcularEfectividad(0, 0), 0);
});

test('PU-06 valida los datos del cliente', () => {
  const ok = { tipo_documento: 'DNI', numero_documento: '45123378', nombres: 'Ana', apellidos: 'Quispe', correo: 'ana@correo.test', consentimiento_datos: true };
  assert.deepEqual(validarCliente(ok), []);
  assert.ok(validarCliente({ ...ok, numero_documento: '123' }).includes('El DNI debe tener 8 dígitos'));
  assert.ok(validarCliente({ ...ok, correo: 'ana@' }).includes('Correo inválido'));
  assert.ok(validarCliente({ ...ok, consentimiento_datos: false }).length === 1);
});

test('PU-07 valida visitas y promociones', () => {
  assert.deepEqual(validarVisita({ area: 'hotel', monto: 0 }), []);
  assert.equal(validarVisita({ area: 'piscina', monto: -5 }).length, 2);
  const promo = { titulo: 'Noche VIP', descripcion: 'Cena', descuento: 20, segmento_id: 1, fecha_inicio: '2026-12-01', fecha_fin: '2026-12-31' };
  assert.deepEqual(validarPromocion(promo), []);
  assert.ok(validarPromocion({ ...promo, fecha_fin: '2026-11-01' }).includes('La fecha de fin no puede ser anterior a la de inicio'));
  assert.ok(validarPromocion({ ...promo, descuento: 150 }).includes('El descuento debe estar entre 1 y 100'));
});

// ----- Entrega definitiva -----

test('PU-08 elige el área preferida: más visitas, luego más gasto, luego orden alfabético (RF-05)', () => {
  assert.equal(elegirAreaPreferida({}), null);
  assert.equal(elegirAreaPreferida({ hotel: { visitas: 2, gasto: 100 }, casino: { visitas: 3, gasto: 50 } }), 'casino');
  assert.equal(elegirAreaPreferida({ hotel: { visitas: 2, gasto: 900 }, casino: { visitas: 2, gasto: 50 } }), 'hotel');
  assert.equal(elegirAreaPreferida({ restaurante: { visitas: 1, gasto: 80 }, casino: { visitas: 1, gasto: 80 } }), 'casino');
  assert.equal(elegirAreaPreferida({ hotel: { visitas: 0, gasto: 0 } }), null);
});

test('PU-09 una promoción de un área solo llega a quienes prefieren esa área (RF-05, RF-06)', () => {
  const clientes = [
    { id: 1, consentimiento_marketing: 1, area_preferida: 'casino' },
    { id: 2, consentimiento_marketing: 1, area_preferida: 'hotel' },
    { id: 3, consentimiento_marketing: 0, area_preferida: 'casino' }
  ];
  assert.deepEqual(filtrarDestinatarios(clientes, [], 'casino').map(c => c.id), [1]);
  assert.deepEqual(filtrarDestinatarios(clientes, [], null).map(c => c.id), [1, 2]);
});

test('PU-10 sugiere promociones por segmento y área, sin repetir las vigentes (RF-07)', () => {
  const grupos = [
    { segmento: 'VIP', area: 'casino', clientes: 2, con_consentimiento: 2 },
    { segmento: 'FRECUENTE', area: 'espectaculos', clientes: 4, con_consentimiento: 3 },
    { segmento: 'OCASIONAL', area: 'hotel', clientes: 3, con_consentimiento: 0 },
    { segmento: 'INACTIVO', area: null, clientes: 6, con_consentimiento: 4 }
  ];
  const s = sugerirPromociones(grupos, [{ segmento: 'VIP', area: 'casino' }]);
  assert.deepEqual(s.map(x => [x.segmento, x.alcance]), [['INACTIVO', 4], ['FRECUENTE', 3]]);
  assert.equal(s[1].titulo, 'Función preferente · Frecuente');
  assert.equal(s[1].descuento, 15);
  assert.equal(armarSugerencia('INACTIVO', 'casino').area, null, 'a los inactivos se les ofrece volver, sin área');
  assert.equal(armarSugerencia('OTRO', 'casino'), null);
});

test('PU-11 valida el rango de fechas de los reportes (RF-08)', () => {
  const hoy = new Date(2026, 11, 1, 10, 0);
  assert.deepEqual(resolverRango(undefined, undefined, hoy), { desde: '2026-11-02', hasta: '2026-12-01', errores: [] });
  assert.deepEqual(resolverRango('2026-11-01', '2026-11-30', hoy).errores, []);
  assert.ok(resolverRango('2026-12-10', '2026-12-01', hoy).errores[0].includes('posterior'));
  assert.ok(resolverRango('2026-02-30', '2026-03-01', hoy).errores[0].includes('formato'));
  assert.ok(resolverRango('2025-01-01', '2026-12-01', hoy).errores[0].includes('un año'));
  const orden = ordenarPorExito([{ id: 1, efectividad: 10, usados: 1 }, { id: 2, efectividad: 50, usados: 1 }, { id: 3, efectividad: 50, usados: 4 }]);
  assert.deepEqual(orden.map(p => p.id), [3, 2, 1]);
});

test('PU-12 valida usuarios y contraseñas, y protege al admin de quitarse el acceso (RF-12)', () => {
  assert.deepEqual(validarClave('Casino2026'), []);
  assert.equal(validarClave('corta1').length, 1);
  assert.equal(validarClave('soloLetras').length, 1);
  assert.deepEqual(validarUsuario({ nombre: 'Ana', correo: 'ana@atlanticcity.test', rol: 'marketing', clave: 'Clave2026' }, { nuevo: true }), []);
  assert.ok(validarUsuario({ nombre: '', correo: 'x', rol: 'jefe', clave: '1' }, { nuevo: true }).length >= 4);
  assert.deepEqual(validarUsuario({ activo: 0 }), [], 'una edición solo valida lo que cambia');
  assert.equal(cambioSobreSiMismo(1, 1, { activo: 0 }), 'No puede desactivar su propio usuario');
  assert.equal(cambioSobreSiMismo(1, 1, { rol: 'gerencia' }), 'No puede quitarse el rol de administrador');
  assert.equal(cambioSobreSiMismo(1, 2, { activo: 0 }), null);
});

test('PU-13 avisa las promociones vigentes que vencen en los próximos 7 días (RF-10)', () => {
  const promos = [
    { id: 1, titulo: 'Hoy', estado: 'enviada', fecha_fin: '2026-12-01' },
    { id: 2, titulo: 'En 7 días', estado: 'borrador', fecha_fin: '2026-12-08' },
    { id: 3, titulo: 'En 8 días', estado: 'enviada', fecha_fin: '2026-12-09' },
    { id: 4, titulo: 'Ya vencida', estado: 'enviada', fecha_fin: '2026-11-30' },
    { id: 5, titulo: 'Finalizada', estado: 'finalizada', fecha_fin: '2026-12-03' }
  ];
  assert.deepEqual(promocionesPorVencer(promos, '2026-12-01').map(p => [p.id, p.dias_restantes]), [[1, 0], [2, 7]]);
  assert.deepEqual(promocionesPorVencer(promos, '2026-12-30'), []);
});
