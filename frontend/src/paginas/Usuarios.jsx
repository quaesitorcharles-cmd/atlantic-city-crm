import { useEffect, useState, useCallback } from 'react';
import { api, fechaCorta, leerSesion } from '../api.js';
import { Alerta, Cargando } from '../componentes.jsx';

// Administración de usuarios (RF-12). Solo el rol admin (TI) entra a esta pantalla.
const ROLES = [
  ['admin', 'Administrador TI'],
  ['marketing', 'Marketing'],
  ['atencion', 'Servicio al Cliente'],
  ['operaciones', 'Operaciones'],
  ['gerencia', 'Gerencia']
];
const VACIO = { nombre: '', correo: '', rol: 'operaciones', clave: '' };

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState(null);
  const [f, setF] = useState(VACIO);
  const [claves, setClaves] = useState({}); // contraseña nueva escrita para cada usuario
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const miId = leerSesion()?.usuario?.id;

  const cargar = useCallback(() => {
    api('/usuarios/admin').then(setUsuarios).catch(setError);
  }, []);
  useEffect(cargar, [cargar]);

  async function ejecutar(accion, mensaje) {
    setError(null);
    setAviso(null);
    try {
      await accion();
      setAviso(mensaje);
      cargar();
      return true;
    } catch (err) {
      setError(err);
      return false;
    }
  }

  async function crear(e) {
    e.preventDefault();
    const ok = await ejecutar(() => api('/usuarios', { metodo: 'POST', datos: f }), `Usuario ${f.correo} creado.`);
    if (ok) setF(VACIO);
  }

  const cambiar = (u, datos, mensaje) => ejecutar(() => api(`/usuarios/${u.id}`, { metodo: 'PATCH', datos }), mensaje);

  async function asignarClave(u) {
    const ok = await ejecutar(() => api(`/usuarios/${u.id}/clave`, { metodo: 'PUT', datos: { clave: claves[u.id] || '' } }),
      `Contraseña de ${u.nombre} actualizada. Entréguela al usuario por un medio seguro.`);
    if (ok) setClaves({ ...claves, [u.id]: '' });
  }

  return (
    <>
      <h1 className="h3 mb-3">Usuarios del sistema</h1>
      <Alerta error={error} />
      {aviso && <div className="alert alert-success">{aviso}</div>}

      <form className="card ac-tarjeta p-3 mb-4" onSubmit={crear} noValidate>
        <h2 className="h6">Nuevo usuario</h2>
        <div className="row g-2">
          <div className="col-md-3"><input className="form-control" placeholder="Nombre" aria-label="Nombre" value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} /></div>
          <div className="col-md-3"><input className="form-control" type="email" placeholder="Correo" aria-label="Correo" value={f.correo} onChange={e => setF({ ...f, correo: e.target.value })} /></div>
          <div className="col-md-2">
            <select className="form-select" aria-label="Rol" value={f.rol} onChange={e => setF({ ...f, rol: e.target.value })}>
              {ROLES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </div>
          <div className="col-md-3"><input className="form-control" type="password" placeholder="Contraseña inicial" aria-label="Contraseña inicial" autoComplete="new-password" value={f.clave} onChange={e => setF({ ...f, clave: e.target.value })} /></div>
          <div className="col-md-1"><button className="btn btn-primary w-100">Crear</button></div>
        </div>
        <p className="small text-muted mt-2 mb-0">La contraseña debe tener al menos 8 caracteres, con letras y números.</p>
      </form>

      {!usuarios ? <Cargando /> : (
        <div className="card ac-tarjeta table-responsive">
          <table className="table mb-0 align-middle">
            <thead><tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Nueva contraseña</th><th></th></tr></thead>
            <tbody>
              {usuarios.map(u => {
                const soyYo = u.id === miId;
                return (
                  <tr key={u.id} className={u.activo ? '' : 'table-secondary'}>
                    <td><strong>{u.nombre}</strong>{soyYo && <span className="badge text-bg-info ms-2">usted</span>}
                      <div className="small text-muted">{u.correo} · desde {fechaCorta(u.creado_en).slice(0, 10)}</div></td>
                    <td>
                      <select className="form-select form-select-sm" aria-label={`Rol de ${u.nombre}`} value={u.rol} disabled={soyYo}
                        onChange={e => cambiar(u, { rol: e.target.value }, `Rol de ${u.nombre} cambiado.`)}>
                        {ROLES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                      </select>
                    </td>
                    <td>{u.activo ? <span className="badge bg-success">Activo</span> : <span className="badge bg-secondary">Inactivo</span>}</td>
                    <td>
                      <div className="input-group input-group-sm">
                        <input type="password" className="form-control" aria-label={`Nueva contraseña de ${u.nombre}`} autoComplete="new-password"
                          value={claves[u.id] || ''} onChange={e => setClaves({ ...claves, [u.id]: e.target.value })} />
                        <button className="btn btn-outline-secondary" disabled={!claves[u.id]} onClick={() => asignarClave(u)}>Asignar</button>
                      </div>
                    </td>
                    <td className="text-end">
                      {!soyYo && (u.activo
                        ? <button className="btn btn-sm btn-outline-danger" onClick={() => cambiar(u, { activo: false }, `${u.nombre} ya no puede ingresar al sistema.`)}>Desactivar</button>
                        : <button className="btn btn-sm btn-outline-success" onClick={() => cambiar(u, { activo: true }, `${u.nombre} puede volver a ingresar.`)}>Reactivar</button>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="small text-muted mt-2">Los usuarios no se borran: se desactivan, para conservar el historial de lo que registraron.</p>
    </>
  );
}
