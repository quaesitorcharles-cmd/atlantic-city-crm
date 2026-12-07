// Formulario de cliente: se usa para registrar (ClienteNuevo) y para editar (ClienteEditar)

export const CLIENTE_VACIO = {
  tipo_documento: 'DNI', numero_documento: '', nombres: '', apellidos: '', correo: '',
  telefono: '', fecha_nacimiento: '', consentimiento_datos: false, consentimiento_marketing: false
};

// Validación en el navegador (el backend vuelve a validar)
export function validarFormCliente(f) {
  const e = [];
  const doc = String(f.numero_documento || '').replace(/[\s.-]/g, '');
  if (f.tipo_documento === 'DNI' && !/^\d{8}$/.test(doc)) e.push('El DNI debe tener 8 dígitos');
  if (f.tipo_documento !== 'DNI' && !/^[A-Za-z0-9]{6,20}$/.test(doc)) e.push('Documento inválido');
  if (!String(f.nombres || '').trim()) e.push('Los nombres son obligatorios');
  if (!String(f.apellidos || '').trim()) e.push('Los apellidos son obligatorios');
  if (f.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.correo.trim())) e.push('Correo inválido');
  if (f.telefono && !/^\+?\d{7,15}$/.test(String(f.telefono).replace(/\s/g, ''))) e.push('Teléfono inválido');
  if (!f.consentimiento_datos) e.push('Se requiere el consentimiento de tratamiento de datos (Ley N.° 29733)');
  return e;
}

export default function FormCliente({ f, setF, alGuardar, textoBoton, alCambiar }) {
  const cambiar = e => {
    const { name, value, type, checked } = e.target;
    setF({ ...f, [name]: type === 'checkbox' ? checked : value });
    alCambiar?.();
  };

  return (
    <form className="card ac-tarjeta p-4" onSubmit={alGuardar} noValidate>
      <div className="row g-3">
        <div className="col-md-3">
          <label className="form-label" htmlFor="tipo_documento">Tipo de documento</label>
          <select id="tipo_documento" name="tipo_documento" className="form-select" value={f.tipo_documento} onChange={cambiar}>
            <option>DNI</option><option>CE</option><option>PASAPORTE</option>
          </select>
        </div>
        <div className="col-md-3">
          <label className="form-label" htmlFor="numero_documento">Número</label>
          <input id="numero_documento" name="numero_documento" className="form-control" value={f.numero_documento} onChange={cambiar} required />
        </div>
        <div className="col-md-3">
          <label className="form-label" htmlFor="nombres">Nombres</label>
          <input id="nombres" name="nombres" className="form-control" value={f.nombres} onChange={cambiar} required />
        </div>
        <div className="col-md-3">
          <label className="form-label" htmlFor="apellidos">Apellidos</label>
          <input id="apellidos" name="apellidos" className="form-control" value={f.apellidos} onChange={cambiar} required />
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="correo">Correo</label>
          <input id="correo" name="correo" type="email" className="form-control" value={f.correo || ''} onChange={cambiar} />
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="telefono">Teléfono</label>
          <input id="telefono" name="telefono" className="form-control" value={f.telefono || ''} onChange={cambiar} />
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="fecha_nacimiento">Fecha de nacimiento</label>
          <input id="fecha_nacimiento" name="fecha_nacimiento" type="date" className="form-control" value={f.fecha_nacimiento || ''} onChange={cambiar} />
        </div>
        <div className="col-12">
          <div className="form-check">
            <input id="cd" name="consentimiento_datos" type="checkbox" className="form-check-input" checked={!!f.consentimiento_datos} onChange={cambiar} />
            <label className="form-check-label" htmlFor="cd">Autoriza el tratamiento de sus datos personales (Ley N.° 29733) — obligatorio</label>
          </div>
          <div className="form-check">
            <input id="cm" name="consentimiento_marketing" type="checkbox" className="form-check-input" checked={!!f.consentimiento_marketing} onChange={cambiar} />
            <label className="form-check-label" htmlFor="cm">Acepta recibir promociones</label>
          </div>
        </div>
      </div>
      <div className="mt-4"><button className="btn btn-primary">{textoBoton}</button></div>
    </form>
  );
}
