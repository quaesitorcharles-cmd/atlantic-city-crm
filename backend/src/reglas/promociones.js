// Reglas de promociones dirigidas y sugeridas (RF-06, RF-07, CU-07). Funciones puras.

/**
 * Elige a quién se envía una promoción: clientes del segmento que dieron
 * consentimiento de marketing (Ley N.° 29733) y que aún no la recibieron.
 * Si la promoción es de un área, solo llega a quienes prefieren esa área.
 */
function filtrarDestinatarios(clientesDelSegmento, idsYaEnviados = [], area = null) {
  const enviados = new Set(idsYaEnviados.map(Number));
  return clientesDelSegmento.filter(c =>
    Number(c.consentimiento_marketing) === 1 &&
    !enviados.has(Number(c.id)) &&
    (!area || c.area_preferida === area)
  );
}

// Efectividad = usados / enviados, en porcentaje con 1 decimal
function calcularEfectividad(enviados, usados) {
  if (!enviados) return 0;
  return Math.round((usados / enviados) * 1000) / 10;
}

// ---------------- Promociones sugeridas (RF-07) ----------------
// Cada segmento tiene un objetivo comercial y un descuento sugerido (acordados con Marketing).
const POR_SEGMENTO = {
  VIP: { descuento: 20, objetivo: 'fidelizar a los clientes de mayor valor' },
  FRECUENTE: { descuento: 15, objetivo: 'que vuelvan más seguido y pasen a VIP' },
  OCASIONAL: { descuento: 10, objetivo: 'aumentar la frecuencia de visitas' },
  INACTIVO: { descuento: 25, objetivo: 'reactivar a quienes no vienen hace más de 90 días' }
};

// Qué se ofrece según el área que el cliente más visita
const POR_AREA = {
  casino: { nombre: 'Casino', titulo: 'Noche de casino', oferta: 'en fichas de juego' },
  hotel: { nombre: 'Hotel', titulo: 'Escapada al hotel', oferta: 'en la tarifa de habitación' },
  restaurante: { nombre: 'Restaurante', titulo: 'Cena especial', oferta: 'en el consumo del restaurante' },
  espectaculos: { nombre: 'Espectáculos', titulo: 'Función preferente', oferta: 'en entradas para espectáculos' }
};

const NOMBRE_SEGMENTO = { VIP: 'VIP', FRECUENTE: 'Frecuente', OCASIONAL: 'Ocasional', INACTIVO: 'Inactivo' };

/** Arma la sugerencia para un segmento y un área (el área puede ser null). */
function armarSugerencia(segmento, area) {
  const s = POR_SEGMENTO[segmento];
  if (!s) return null;
  if (segmento === 'INACTIVO' || !area || !POR_AREA[area]) {
    return {
      segmento, area: null,
      titulo: segmento === 'INACTIVO' ? 'Te extrañamos: vuelve a Atlantic City' : `Beneficio ${NOMBRE_SEGMENTO[segmento]}`,
      descripcion: `${s.descuento} % de descuento en tu próxima visita`,
      descuento: s.descuento,
      motivo: `Objetivo: ${s.objetivo}.`
    };
  }
  const a = POR_AREA[area];
  return {
    segmento, area,
    titulo: `${a.titulo} · ${NOMBRE_SEGMENTO[segmento]}`,
    descripcion: `${s.descuento} % de descuento ${a.oferta}`,
    descuento: s.descuento,
    motivo: `Área que más visitan: ${a.nombre}. Objetivo: ${s.objetivo}.`
  };
}

/**
 * Sugiere promociones a partir de los grupos de clientes (segmento + área preferida).
 * @param {Array<{segmento:string, area:string|null, clientes:number, con_consentimiento:number}>} grupos
 * @param {Array<{segmento:string, area:string|null}>} vigentes promociones que aún no terminan
 * @returns sugerencias ordenadas por alcance (clientes que la recibirían), de mayor a menor.
 *          No sugiere para grupos sin clientes con consentimiento ni para los que ya tienen
 *          una promoción vigente (del mismo segmento y área, o de todo el segmento).
 */
function sugerirPromociones(grupos, vigentes = []) {
  const cubierto = g => vigentes.some(v => v.segmento === g.segmento && (!v.area || v.area === g.area));
  return grupos
    .filter(g => Number(g.con_consentimiento) > 0 && !cubierto(g))
    .map(g => ({ ...armarSugerencia(g.segmento, g.segmento === 'INACTIVO' ? null : g.area), alcance: Number(g.con_consentimiento) }))
    .filter(s => s.titulo)
    .sort((a, b) => b.alcance - a.alcance || a.titulo.localeCompare(b.titulo));
}

// ---------------- Avisos de promociones por vencer (RF-10) ----------------
const DIAS_AVISO = 7;

// Días entre dos fechas 'AAAA-MM-DD' (sin horas, para no depender de la zona horaria)
function diasEntre(desde, hasta) {
  const a = Date.UTC(...desde.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)));
  const b = Date.UTC(...hasta.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)));
  return Math.round((b - a) / 86400000);
}

/**
 * Promociones vigentes que terminan dentro de los próximos 7 días (incluido hoy),
 * ordenadas de la que vence primero a la última.
 * @param {Array<{id:number, titulo:string, estado:string, fecha_fin:string}>} promociones
 * @param {string} hoy fecha 'AAAA-MM-DD'
 */
function promocionesPorVencer(promociones, hoy, dias = DIAS_AVISO) {
  return promociones
    .filter(p => p.estado !== 'finalizada')
    .map(p => ({ id: p.id, titulo: p.titulo, fecha_fin: String(p.fecha_fin).slice(0, 10), dias_restantes: diasEntre(hoy, String(p.fecha_fin).slice(0, 10)) }))
    .filter(p => p.dias_restantes >= 0 && p.dias_restantes <= dias)
    .sort((a, b) => a.dias_restantes - b.dias_restantes || a.id - b.id);
}

module.exports = { filtrarDestinatarios, calcularEfectividad, armarSugerencia, sugerirPromociones, promocionesPorVencer, DIAS_AVISO };
