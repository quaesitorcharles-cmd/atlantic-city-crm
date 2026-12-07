// Manejo centralizado de errores: el usuario recibe un mensaje claro
// y el detalle técnico queda solo en la consola del servidor.

// Envuelve funciones async para que sus errores lleguen a manejarErrores
const asincrono = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

class ErrorHttp extends Error {
  constructor(estado, mensaje, detalle) {
    super(mensaje);
    this.estado = estado;
    this.detalle = detalle;
  }
}

function manejarErrores(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof ErrorHttp) {
    return res.status(err.estado).json({ error: err.message, ...(err.detalle ? { detalle: err.detalle } : {}) });
  }
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'Ya existe un registro con esos datos (documento o correo repetido)' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Error interno del servidor' });
}

module.exports = { asincrono, ErrorHttp, manejarErrores };
