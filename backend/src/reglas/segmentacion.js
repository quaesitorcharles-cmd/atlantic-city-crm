// Reglas de segmentación de clientes (RF-05) según frecuencia y gasto
// de los últimos 90 días. Función pura: se prueba con pruebas unitarias.

const DIAS_VENTANA = 90;

// Umbrales del piloto (se pueden ajustar con Marketing)
const REGLAS = {
  VIP: { visitasMin: 8, gastoMin: 5000 },
  FRECUENTE: { visitasMin: 4 },
  OCASIONAL: { visitasMin: 1 }
};

/**
 * Devuelve el código del segmento según la actividad del cliente.
 * @param {{visitas:number, gasto:number}} actividad visitas y gasto (S/) en los últimos 90 días
 * @returns {'VIP'|'FRECUENTE'|'OCASIONAL'|'INACTIVO'}
 */
function calcularSegmento({ visitas, gasto }) {
  const v = Number(visitas) || 0;
  const g = Number(gasto) || 0;
  if (v >= REGLAS.VIP.visitasMin && g >= REGLAS.VIP.gastoMin) return 'VIP';
  if (v >= REGLAS.FRECUENTE.visitasMin) return 'FRECUENTE';
  if (v >= REGLAS.OCASIONAL.visitasMin) return 'OCASIONAL';
  return 'INACTIVO';
}

/**
 * Elige el área preferida del cliente: la de más visitas; si empatan, la de más gasto;
 * si también empatan, la primera en orden alfabético (así el resultado siempre es el mismo).
 * @param {Object<string,{visitas:number, gasto:number}>} porArea visitas y gasto por área
 * @returns {string|null} área o null si no hay visitas
 */
function elegirAreaPreferida(porArea) {
  const areas = Object.keys(porArea).filter(a => Number(porArea[a].visitas) > 0);
  if (!areas.length) return null;
  areas.sort((a, b) =>
    (porArea[b].visitas - porArea[a].visitas) ||
    (porArea[b].gasto - porArea[a].gasto) ||
    a.localeCompare(b));
  return areas[0];
}

/**
 * Resume las visitas de un cliente dentro de la ventana de 90 días.
 * @param {Array<{fecha:string, monto:number, area:string}>} visitas
 * @param {Date} hoy fecha de referencia (se pasa para poder probarla)
 */
function resumirActividad(visitas, hoy = new Date()) {
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() - DIAS_VENTANA);
  const recientes = visitas.filter(v => new Date(String(v.fecha).replace(' ', 'T')) >= limite);

  const porArea = {};
  for (const v of recientes) {
    porArea[v.area] = porArea[v.area] || { visitas: 0, gasto: 0 };
    porArea[v.area].visitas += 1;
    porArea[v.area].gasto += Number(v.monto || 0);
  }
  const areaPreferida = elegirAreaPreferida(porArea);

  return {
    visitas: recientes.length,
    gasto: Math.round(recientes.reduce((s, v) => s + Number(v.monto || 0), 0) * 100) / 100,
    areaPreferida
  };
}

module.exports = { calcularSegmento, elegirAreaPreferida, resumirActividad, REGLAS, DIAS_VENTANA };
