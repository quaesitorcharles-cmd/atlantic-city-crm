import { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom';
import { api, soles, fechaCorta, nombreArea } from '../api.js';
import { Alerta, Cargando, Segmento } from '../componentes.jsx';

// Perfil 360° del cliente: datos, actividad, visitas, promociones e incidencias
export default function Cliente360({ rol }) {
  const { id } = useParams();
  const [c, setC] = useState(null);
  const [error, setError] = useState(null);
  const [visita, setVisita] = useState({ area: 'casino', monto: '' });
  const [errorVisita, setErrorVisita] = useState(null);
  const [aviso, setAviso] = useState(useLocation().state?.aviso || null);
  const navegar = useNavigate();

  const cargar = useCallback(() => {
    api(`/clientes/${id}`).then(setC).catch(setError);
  }, [id]);
  useEffect(cargar, [cargar]);

  async function registrarVisita(e) {
    e.preventDefault();
    setErrorVisita(null);
    try {
      await api(`/clientes/${id}/visitas`, { metodo: 'POST', datos: { area: visita.area, monto: Number(visita.monto) } });
      setVisita({ area: visita.area, monto: '' });
      cargar();
    } catch (err) {
      setErrorVisita(err);
    }
  }

  // Registra que el cliente usó una promoción (mide la efectividad)
  async function marcarUsada(p) {
    setError(null);
    try {
      await api(`/promociones/${p.id}/uso`, { metodo: 'POST', datos: { cliente_id: Number(id) } });
      setAviso(`Se registró el uso de "${p.titulo}".`);
      cargar();
    } catch (err) {
      setError(err);
    }
  }

  if (error && !c) return <Alerta error={error} />;
  if (!c) return <Cargando />;

  const puedeVisita = ['admin', 'operaciones', 'atencion'].includes(rol);
  const puedeEditar = ['admin', 'operaciones', 'atencion', 'marketing'].includes(rol);
  const puedeCrearPromo = ['admin', 'marketing'].includes(rol);

  return (
    <>
      <Link to="/clientes" className="small">← Volver a clientes</Link>
      <div className="d-flex align-items-center gap-3 my-3 flex-wrap">
        <h1 className="h3 mb-0">{c.nombres} {c.apellidos}</h1>
        <Segmento codigo={c.segmento} />
        {puedeEditar && <Link className="btn btn-sm btn-outline-primary ms-auto" to={`/clientes/${id}/editar`}>Editar datos</Link>}
      </div>
      {aviso && <div className="alert alert-success">{aviso}</div>}
      <Alerta error={error} />
      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card ac-tarjeta p-3 h-100">
            <h2 className="h6">Datos</h2>
            <dl className="row small mb-0">
              <dt className="col-5">Documento</dt><dd className="col-7">{c.tipo_documento} {c.numero_documento}</dd>
              <dt className="col-5">Correo</dt><dd className="col-7">{c.correo || '—'}</dd>
              <dt className="col-5">Teléfono</dt><dd className="col-7">{c.telefono || '—'}</dd>
              <dt className="col-5">Nacimiento</dt><dd className="col-7">{c.fecha_nacimiento || '—'}</dd>
              <dt className="col-5">Promociones</dt><dd className="col-7">{c.consentimiento_marketing ? 'Acepta' : 'No acepta'}</dd>
              <dt className="col-5">Área preferida</dt><dd className="col-7">{nombreArea(c.area_preferida)}</dd>
            </dl>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="card ac-tarjeta p-3 h-100">
            <h2 className="h6">Actividad (últimos 90 días)</h2>
            <div className="row text-center">
              <div className="col"><div className="ac-kpi">{c.actividad.visitas}</div><div className="small text-muted">visitas</div></div>
              <div className="col"><div className="ac-kpi">{soles(c.actividad.gasto)}</div><div className="small text-muted">consumo</div></div>
              <div className="col"><div className="ac-kpi">{nombreArea(c.actividad.areaPreferida)}</div><div className="small text-muted">área preferida</div></div>
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card ac-tarjeta p-3 h-100">
            <h2 className="h6">Visitas</h2>
            {puedeVisita && (
              <form className="row g-2 mb-3" onSubmit={registrarVisita}>
                <div className="col-5">
                  <select className="form-select form-select-sm" aria-label="Área" value={visita.area} onChange={e => setVisita({ ...visita, area: e.target.value })}>
                    <option value="casino">Casino</option><option value="hotel">Hotel</option>
                    <option value="restaurante">Restaurante</option><option value="espectaculos">Espectáculos</option>
                  </select>
                </div>
                <div className="col-4">
                  <input className="form-control form-control-sm" type="number" min="0" step="0.01" placeholder="Monto S/" aria-label="Monto"
                    value={visita.monto} onChange={e => setVisita({ ...visita, monto: e.target.value })} required />
                </div>
                <div className="col-3"><button className="btn btn-sm btn-primary w-100">Registrar</button></div>
                <div className="col-12"><Alerta error={errorVisita} /></div>
              </form>
            )}
            <div style={{ maxHeight: 260, overflowY: 'auto' }} tabIndex={0} role="region" aria-label="Historial de visitas">
              <table className="table table-sm mb-0">
                <thead><tr><th>Fecha</th><th>Área</th><th className="text-end">Monto</th></tr></thead>
                <tbody>
                  {c.visitas.map(v => (
                    <tr key={v.id}><td>{fechaCorta(v.fecha)}</td><td>{nombreArea(v.area)}</td><td className="text-end">{soles(v.monto)}</td></tr>
                  ))}
                  {c.visitas.length === 0 && <tr><td colSpan="3" className="text-muted">Sin visitas.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          {c.sugerencia && (
            <div className="card ac-tarjeta p-3 mb-3 border-start border-4 border-warning">
              <h2 className="h6 mb-1">Promoción sugerida para este cliente</h2>
              <div><strong>{c.sugerencia.titulo}</strong> — {c.sugerencia.descripcion}</div>
              <div className="small text-muted">{c.sugerencia.motivo}</div>
              {puedeCrearPromo && (
                <button className="btn btn-sm btn-warning mt-2 align-self-start"
                  onClick={() => navegar('/promociones', { state: { sugerencia: c.sugerencia } })}>Crear promoción con esta sugerencia</button>
              )}
            </div>
          )}
          <div className="card ac-tarjeta p-3 mb-3">
            <h2 className="h6">Promociones recibidas</h2>
            {c.promociones.length === 0 ? <p className="small text-muted mb-0">Ninguna.</p> : (
              <ul className="small mb-0 list-unstyled">{c.promociones.map(p => (
                <li key={p.id} className="d-flex align-items-center gap-2 mb-1">
                  <span>{p.titulo} ({p.descuento} %) — {p.usado_en ? `usada ${fechaCorta(p.usado_en)}` : 'sin usar'}</span>
                  {!p.usado_en && puedeEditar && (
                    <button className="btn btn-sm btn-outline-success py-0 ms-auto" onClick={() => marcarUsada(p)}>Marcar como usada</button>
                  )}
                </li>
              ))}</ul>
            )}
          </div>
          <div className="card ac-tarjeta p-3">
            <h2 className="h6">Quejas y solicitudes</h2>
            {c.incidencias.length === 0 ? <p className="small text-muted mb-0">Ninguna.</p> : (
              <ul className="small mb-0">{c.incidencias.map(i => (
                <li key={i.id}><span className="text-capitalize">{i.tipo}</span>: {i.descripcion} — <em>{i.estado}</em> (resp.: {i.responsable})</li>
              ))}</ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
