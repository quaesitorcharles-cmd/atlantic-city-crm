import { useEffect, useState, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { api, nombreArea, AREAS_LISTA } from '../api.js';
import { Alerta, Cargando, Segmento } from '../componentes.jsx';

const VACIA = { titulo: '', descripcion: '', segmento_id: '', area: '', descuento: '', fecha_inicio: '', fecha_fin: '' };

// Fecha local AAAA-MM-DD, sumando días a hoy
function fechaMas(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function Promociones() {
  const [lista, setLista] = useState(null);
  const [segmentos, setSegmentos] = useState([]);
  const [sugeridas, setSugeridas] = useState([]);
  const [avisos, setAvisos] = useState([]);
  const [f, setF] = useState(VACIA);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const sugerenciaRecibida = useLocation().state?.sugerencia;

  const cargar = useCallback(() => {
    api('/promociones').then(setLista).catch(setError);
    api('/segmentos').then(setSegmentos).catch(setError);
    api('/promociones/sugeridas').then(setSugeridas).catch(setError);
    api('/promociones/avisos').then(setAvisos).catch(setError);
  }, []);
  useEffect(cargar, [cargar]);

  // Llena el formulario con una sugerencia (desde esta página o desde el perfil de un cliente)
  const usarSugerencia = useCallback((s, listaSegmentos) => {
    const seg = s.segmento_id || listaSegmentos.find(x => x.codigo === s.segmento)?.id || '';
    setF({
      titulo: s.titulo, descripcion: s.descripcion, segmento_id: String(seg), area: s.area || '',
      descuento: String(s.descuento), fecha_inicio: fechaMas(0), fecha_fin: fechaMas(30)
    });
    setAviso('Formulario completado con la sugerencia. Revise los datos y presione "Crear".');
  }, []);

  useEffect(() => {
    if (sugerenciaRecibida && segmentos.length) usarSugerencia(sugerenciaRecibida, segmentos);
  }, [sugerenciaRecibida, segmentos, usarSugerencia]);

  const cambiar = e => setF({ ...f, [e.target.name]: e.target.value });
  const elegido = segmentos.find(s => String(s.id) === String(f.segmento_id));
  const alcance = elegido && (f.area ? (elegido.por_area?.[f.area] || { clientes: 0, con_consentimiento: 0 }) : elegido);

  async function crear(e) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    try {
      await api('/promociones', {
        metodo: 'POST',
        datos: { ...f, segmento_id: Number(f.segmento_id), descuento: Number(f.descuento), area: f.area || null }
      });
      setF(VACIA);
      setAviso('Promoción creada en borrador. Revise y presione "Enviar".');
      cargar();
    } catch (err) {
      setError(err);
    }
  }

  async function enviar(p) {
    setError(null);
    try {
      const r = await api(`/promociones/${p.id}/enviar`, { metodo: 'POST' });
      setAviso(`"${p.titulo}": enviada a ${r.enviados} cliente(s). Excluidos sin consentimiento: ${r.excluidos_sin_consentimiento}. Ya la tenían: ${r.ya_la_tenian}.`);
      cargar();
    } catch (err) {
      setError(err);
    }
  }

  async function recalcular() {
    setError(null);
    try {
      const r = await api('/segmentos/recalcular', { metodo: 'POST' });
      setAviso(`Segmentos recalculados para ${r.clientes} clientes.`);
      cargar();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="h3 mb-0">Promociones dirigidas</h1>
        <button className="btn btn-outline-secondary btn-sm" onClick={recalcular}>Recalcular segmentos</button>
      </div>
      <Alerta error={error} />
      {aviso && <div className="alert alert-success">{aviso}</div>}
      {avisos.length > 0 && (
        <div className="alert alert-warning" role="status">
          <strong>Promociones por vencer (próximos 7 días):</strong>
          <ul className="mb-0">{avisos.map(a => (
            <li key={a.id}>{a.titulo} — {a.dias_restantes === 0 ? 'vence hoy' : `vence en ${a.dias_restantes} día(s)`} ({a.fecha_fin})</li>
          ))}</ul>
        </div>
      )}

      <div className="card ac-tarjeta p-3 mb-4">
        <h2 className="h6 mb-1">Promociones sugeridas</h2>
        <p className="small text-muted">Calculadas con el segmento y el área que más visita cada grupo de clientes. No se sugiere lo que ya tiene una promoción vigente.</p>
        {sugeridas.length === 0 ? <p className="small text-muted mb-0">No hay sugerencias pendientes.</p> : (
          <div className="table-responsive">
            <table className="table table-sm mb-0 align-middle">
              <thead><tr><th>Sugerencia</th><th>Público</th><th className="text-end">Llegaría a</th><th></th></tr></thead>
              <tbody>
                {sugeridas.map(s => (
                  <tr key={`${s.segmento}-${s.area}`}>
                    <td><strong>{s.titulo}</strong><div className="small text-muted">{s.descripcion}. {s.motivo}</div></td>
                    <td className="text-nowrap"><Segmento codigo={s.segmento} /> {s.area ? nombreArea(s.area) : 'Todas las áreas'}</td>
                    <td className="text-end text-nowrap">{s.alcance} cliente(s)</td>
                    <td><button className="btn btn-sm btn-warning text-nowrap" onClick={() => usarSugerencia(s, segmentos)}>Usar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className="card ac-tarjeta p-3 mb-4" onSubmit={crear} noValidate>
        <h2 className="h6">Nueva promoción</h2>
        <div className="row g-2">
          <div className="col-md-4"><input name="titulo" className="form-control" placeholder="Título" aria-label="Título" value={f.titulo} onChange={cambiar} /></div>
          <div className="col-md-8"><input name="descripcion" className="form-control" placeholder="Descripción" aria-label="Descripción" value={f.descripcion} onChange={cambiar} /></div>
          <div className="col-md-3">
            <select name="segmento_id" className="form-select" aria-label="Segmento" value={f.segmento_id} onChange={cambiar}>
              <option value="">Segmento…</option>
              {segmentos.map(s => <option key={s.id} value={s.id}>{s.nombre} ({s.clientes})</option>)}
            </select>
          </div>
          <div className="col-md-3">
            <select name="area" className="form-select" aria-label="Área preferida" value={f.area} onChange={cambiar}>
              <option value="">Todas las áreas</option>
              {AREAS_LISTA.map(a => <option key={a.valor} value={a.valor}>Prefieren {a.texto.toLowerCase()}</option>)}
            </select>
          </div>
          <div className="col-md-2"><input name="descuento" type="number" min="1" max="100" className="form-control" placeholder="% desc." aria-label="Descuento" value={f.descuento} onChange={cambiar} /></div>
          <div className="col-md-2"><input name="fecha_inicio" type="date" className="form-control" aria-label="Inicio" value={f.fecha_inicio} onChange={cambiar} /></div>
          <div className="col-md-2"><input name="fecha_fin" type="date" className="form-control" aria-label="Fin" value={f.fecha_fin} onChange={cambiar} /></div>
          <div className="col-12 d-flex align-items-center gap-3">
            <button className="btn btn-primary px-4">Crear</button>
            {alcance && (
              <span className="small text-muted">
                Llegará a {alcance.con_consentimiento} de {alcance.clientes} cliente(s){f.area ? ` del segmento que prefieren ${nombreArea(f.area).toLowerCase()}` : ' del segmento'}: solo a quienes aceptaron recibir promociones.
              </span>
            )}
          </div>
        </div>
      </form>

      {!lista ? <Cargando /> : (
        <div className="card ac-tarjeta table-responsive">
          <table className="table mb-0">
            <thead><tr><th>Promoción</th><th>Público</th><th>Vigencia</th><th>Estado</th><th className="text-end">Enviadas</th><th className="text-end">Usadas</th><th className="text-end">Efect.</th><th></th></tr></thead>
            <tbody>
              {lista.map(p => (
                <tr key={p.id}>
                  <td><strong>{p.titulo}</strong><div className="small text-muted">{p.descripcion} · {p.descuento} %</div></td>
                  <td className="text-nowrap"><Segmento codigo={p.segmento} /><div className="small text-muted">{p.area ? nombreArea(p.area) : 'Todas las áreas'}</div></td>
                  <td className="small">{p.fecha_inicio} a {p.fecha_fin}</td>
                  <td>{p.estado}</td>
                  <td className="text-end">{p.enviados}</td>
                  <td className="text-end">{p.usados}</td>
                  <td className="text-end">{p.efectividad} %</td>
                  <td><button className="btn btn-sm btn-outline-primary" onClick={() => enviar(p)} disabled={p.estado === 'finalizada'}>Enviar</button></td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan="8" className="text-muted">Aún no hay promociones.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
