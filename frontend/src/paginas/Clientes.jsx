import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, nombreArea, AREAS_LISTA } from '../api.js';
import { Alerta, Cargando, Segmento } from '../componentes.jsx';

export default function Clientes({ rol }) {
  const [clientes, setClientes] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [segmento, setSegmento] = useState('');
  const [area, setArea] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    // Espera 300 ms después de escribir para no consultar en cada tecla
    const t = setTimeout(() => {
      const q = new URLSearchParams();
      if (buscar) q.set('buscar', buscar);
      if (segmento) q.set('segmento', segmento);
      if (area) q.set('area', area);
      api(`/clientes?${q}`).then(setClientes).catch(setError);
    }, 300);
    return () => clearTimeout(t);
  }, [buscar, segmento, area]);

  const puedeRegistrar = ['admin', 'operaciones', 'atencion', 'marketing'].includes(rol);

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0">Clientes</h1>
        {puedeRegistrar && <Link className="btn btn-primary" to="/clientes/nuevo">+ Nuevo cliente</Link>}
      </div>
      <div className="row g-2 mb-3">
        <div className="col-md-6">
          <input className="form-control" placeholder="Buscar por nombre, apellido, documento o correo"
            aria-label="Buscar cliente" value={buscar} onChange={e => setBuscar(e.target.value)} />
        </div>
        <div className="col-md-3">
          <select className="form-select" aria-label="Filtrar por segmento" value={segmento} onChange={e => setSegmento(e.target.value)}>
            <option value="">Todos los segmentos</option>
            {['VIP', 'FRECUENTE', 'OCASIONAL', 'INACTIVO'].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="col-md-3">
          <select className="form-select" aria-label="Filtrar por área preferida" value={area} onChange={e => setArea(e.target.value)}>
            <option value="">Todas las áreas preferidas</option>
            {AREAS_LISTA.map(a => <option key={a.valor} value={a.valor}>{a.texto}</option>)}
          </select>
        </div>
      </div>
      <Alerta error={error} />
      {!clientes ? <Cargando /> : (
        <div className="card ac-tarjeta table-responsive">
          <table className="table table-hover mb-0">
            <thead><tr><th>Cliente</th><th>Documento</th><th>Correo</th><th>Segmento</th><th>Área preferida</th><th>Marketing</th></tr></thead>
            <tbody>
              {clientes.map(c => (
                <tr key={c.id}>
                  <td><Link to={`/clientes/${c.id}`}>{c.apellidos}, {c.nombres}</Link></td>
                  <td>{c.tipo_documento} {c.numero_documento}</td>
                  <td>{c.correo || '—'}</td>
                  <td><Segmento codigo={c.segmento} /></td>
                  <td>{nombreArea(c.area_preferida)}</td>
                  <td>{c.consentimiento_marketing ? 'Sí' : 'No'}</td>
                </tr>
              ))}
              {clientes.length === 0 && <tr><td colSpan="6" className="text-muted">Sin resultados.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {clientes && <p className="small text-muted mt-2">{clientes.length} cliente(s)</p>}
    </>
  );
}
