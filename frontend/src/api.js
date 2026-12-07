// Cliente HTTP del frontend: agrega el token y convierte errores en mensajes claros

const CLAVE_SESION = 'ac_sesion';

export function leerSesion() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_SESION)) || null;
  } catch {
    return null;
  }
}

export function guardarSesion(sesion) {
  try {
    if (sesion) sessionStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    else sessionStorage.removeItem(CLAVE_SESION);
  } catch {
    /* almacenamiento no disponible: la sesión vive solo en memoria */
  }
}

export class ErrorApi extends Error {
  constructor(estado, cuerpo) {
    super(cuerpo?.error || 'Error de comunicación con el servidor');
    this.estado = estado;
    this.detalle = cuerpo?.detalle;
  }
}

export async function api(ruta, { metodo = 'GET', datos } = {}) {
  const sesion = leerSesion();
  const respuesta = await fetch(`/api${ruta}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(sesion?.token ? { Authorization: `Bearer ${sesion.token}` } : {})
    },
    body: datos ? JSON.stringify(datos) : undefined
  });
  const cuerpo = await respuesta.json().catch(() => null);
  if (respuesta.status === 401 && ruta !== '/auth/login') {
    guardarSesion(null);
    window.location.href = '/login';
  }
  if (!respuesta.ok) throw new ErrorApi(respuesta.status, cuerpo);
  return cuerpo;
}

export const soles = n =>
  'S/ ' + Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const AREAS = { casino: 'Casino', hotel: 'Hotel', restaurante: 'Restaurante', espectaculos: 'Espectáculos' };
export const nombreArea = a => AREAS[a] || a || '—';

export const fechaCorta = f => (f ? String(f).slice(0, 16).replace('T', ' ') : '—');

// Descarga un archivo de la API (por ejemplo, un reporte en Excel) con la sesión actual
export async function descargar(ruta, nombreArchivo) {
  const sesion = leerSesion();
  const respuesta = await fetch(`/api${ruta}`, {
    headers: sesion?.token ? { Authorization: `Bearer ${sesion.token}` } : {}
  });
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null);
    throw new ErrorApi(respuesta.status, cuerpo);
  }
  const archivo = await respuesta.blob();
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

export const AREAS_LISTA = Object.entries(AREAS).map(([valor, texto]) => ({ valor, texto }));
