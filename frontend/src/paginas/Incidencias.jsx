import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api, fechaCorta } from '../api.js';
import { Alerta, Cargando } from '../componentes.jsx';

const VACIA = { cliente_id: '', tipo: 'queja', descripcion: '', responsable_id: '' };

export default function Incidencias() {
  const [lista, setLista] = useState(null);
  const [estado, setEstado] = useState('');
  const [clientes, setClientes] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [f, setF] = useState(VACIA);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    api(`/incidencias${estado ? `?estado=${estado}` : ''}`).then(setLista).catch(setError);
  }, [estado]);
  useEffect(cargar, [cargar]);
  useEffect(() => {
    api('/clientes').then(setClientes).catch(setError);
    api('/usuarios').then(setUsuarios).catch(setError);
  }, []);

  const cambiar = e => setF({ ...f, [e.target.name]: e.target.value });

  async function crear(e) {
    e.preventDefault();
    setError(null);
    try {
      await api('/incidencias', { metodo: 'POST', datos: { ...f, cliente_id: Number(f.cliente_id) || null, responsable_id: Number(f.responsable_id) || null } });
      setF(VACIA);
      cargar();
    } catch (err) {
      setError(err);
    }
  }

  async function cambiarEstado(id, nuevo) {
    try {
      await api(`/incidencias/${id}`, { metodo: 'PATCH', datos: { estado: nuevo } });
      cargar();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <h1 className="h3 mb-3">Atención al cliente</h1>
      <Alerta error={error} />
      <form className="card ac-tarjeta p-3 mb-4" onSubmit={crear} noValidate>
        <h2 className="h6">Registrar queja o solicitud</h2>
        <div className="row g-2">
          <div className="col-md-3">
            <select name="cliente_id" className="form-select" aria-label="Cliente" value={f.cliente_id} onChange={cambiar}>
              <option value="">Cliente…</option>
              {clientes.map(c => <option key={c.id} value={c.id}>{c.apellidos}, {c.nombres}</option>)}
            </select>
          </div>
          <div className="col-md-2">
            <select name="tipo" className="form-select" aria-label="Tipo" value={f.tipo} onChange={cambiar}>
              <option value="queja">Queja</option><option value="solicitud">Solicitud</option>
            </select>
          </div>
          <div className="col-md-4"><input name="descripcion" className="form-control" placeholder="Descripción" aria-label="Descripción" value={f.descripcion} onChange={cambiar} /></div>
          <div className="col-md-2">
            <select name="responsable_id" className="form-select" aria-label="Responsable" value={f.responsable_id} onChange={cambiar}>
              <option value="">Responsable…</option>
              {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </div>
          <div className="col-md-1"><button className="btn btn-primary w-100">Crear</button></div>
        </div>
      </form>

      <div className="mb-2" style={{ maxWidth: 240 }}>
        <select className="form-select form-select-sm" aria-label="Filtrar por estado" value={estado} onChange={e => setEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          <option value="abierta">Abiertas</option><option value="en_proceso">En proceso</option><option value="cerrada">Cerradas</option>
        </select>
      </div>
      {!lista ? <Cargando /> : (
        <div className="card ac-tarjeta table-responsive">
          <table className="table mb-0">
            <thead><tr><th>Fecha</th><th>Cliente</th><th>Tipo</th><th>Descripción</th><th>Responsable</th><th>Estado</th><th>Cierre</th></tr></thead>
            <tbody>
              {lista.map(i => (
                <tr key={i.id}>
                  <td className="small">{fechaCorta(i.creada_en)}</td>
                  <td><Link to={`/clientes/${i.cliente_id}`}>{i.cliente}</Link></td>
                  <td className="text-capitalize">{i.tipo}</td>
                  <td className="small">{i.descripcion}</td>
                  <td className="small">{i.responsable}</td>
                  <td>
                    <select className="form-select form-select-sm" aria-label="Estado" value={i.estado} onChange={e => cambiarEstado(i.id, e.target.value)}>
                      <option value="abierta">Abierta</option><option value="en_proceso">En proceso</option><option value="cerrada">Cerrada</option>
                    </select>
                  </td>
                  <td className="small">{i.estado === 'cerrada' ? fechaCorta(i.cerrada_en) : '—'}</td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan="7" className="text-muted">Sin registros.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
