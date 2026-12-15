import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api, descargar, soles, nombreArea } from '../api.js';
import { Alerta, Cargando, Segmento } from '../componentes.jsx';

const REPORTES = [
  ['clientes', 'Clientes'],
  ['visitas', 'Visitas'],
  ['promociones', 'Promociones'],
  ['incidencias', 'Quejas']
];

// Primer y último día del mes anterior, en formato AAAA-MM-DD (hora local)
function mesAnterior(hoy = new Date()) {
  const dosDigitos = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`;
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
  return { desde: iso(inicio), hasta: iso(fin) };
}

export default function Dashboard() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [rango, setRango] = useState({ desde: '', hasta: '' });
  const [descargando, setDescargando] = useState('');

  const cargar = useCallback(r => {
    setError(null);
    const q = new URLSearchParams();
    if (r.desde) q.set('desde', r.desde);
    if (r.hasta) q.set('hasta', r.hasta);
    api(`/reportes/resumen?${q}`)
      .then(d => { setDatos(d); setRango(d.rango); })
      .catch(setError);
  }, []);
  useEffect(() => cargar({}), [cargar]);

  async function exportar(tipo) {
    setError(null);
    setDescargando(tipo);
    try {
      const q = new URLSearchParams({ tipo, desde: rango.desde, hasta: rango.hasta });
      await descargar(`/reportes/excel?${q}`, `reporte_${tipo}_${rango.desde}_a_${rango.hasta}.xlsx`);
    } catch (err) {
      setError(err);
    } finally {
      setDescargando('');
    }
  }

  if (!datos) return error ? <Alerta error={error} /> : <Cargando />;

  const { totales, porSegmento, porArea, promociones, topClientes } = datos;
  const maxSeg = Math.max(...porSegmento.map(s => s.clientes), 1);
  const kpis = [
    ['Clientes registrados', totales.clientes],
    ['Con consentimiento de marketing', totales.con_consentimiento],
    ['Visitas en el periodo', totales.visitas],
    ['Consumo en el periodo', soles(totales.gasto)],
    ['Incidencias abiertas', totales.incidencias_abiertas]
  ];

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
        <div>
          <h1 className="h3 mb-0">Dashboard gerencial</h1>
          <div className="small text-muted">Periodo: del {datos.rango.desde} al {datos.rango.hasta}</div>
        </div>
        <form className="d-flex flex-wrap align-items-end gap-2 no-imprimir" onSubmit={e => { e.preventDefault(); cargar(rango); }}>
          <div><label className="form-label small mb-0" htmlFor="desde">Desde</label>
            <input id="desde" type="date" className="form-control form-control-sm" value={rango.desde} onChange={e => setRango({ ...rango, desde: e.target.value })} /></div>
          <div><label className="form-label small mb-0" htmlFor="hasta">Hasta</label>
            <input id="hasta" type="date" className="form-control form-control-sm" value={rango.hasta} onChange={e => setRango({ ...rango, hasta: e.target.value })} /></div>
          <button className="btn btn-sm btn-primary">Aplicar</button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => cargar(mesAnterior())}>Mes anterior</button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => cargar({})}>Últimos 30 días</button>
        </form>
      </div>
      <Alerta error={error} />

      <div className="card ac-tarjeta p-2 mb-3 no-imprimir">
        <div className="d-flex flex-wrap align-items-center gap-2 small">
          <span className="fw-semibold ms-1">Exportar a Excel:</span>
          {REPORTES.map(([tipo, texto]) => (
            <button key={tipo} className="btn btn-sm btn-outline-success" disabled={!!descargando} onClick={() => exportar(tipo)}>
              {descargando === tipo ? 'Generando…' : texto}
            </button>
          ))}
          <button className="btn btn-sm btn-outline-dark ms-md-auto" onClick={() => window.print()}>Imprimir / guardar PDF</button>
        </div>
      </div>

      <div className="row g-3 mb-4">
        {kpis.map(([t, v]) => (
          <div className="col-6 col-lg" key={t}>
            <div className="card ac-tarjeta p-3 h-100">
              <div className="small text-muted">{t}</div>
              <div className="ac-kpi">{v}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="row g-3">
        <div className="col-lg-6">
          <div className="card ac-tarjeta p-3 h-100">
            <h2 className="h6">Clientes por segmento (hoy)</h2>
            {porSegmento.map(s => (
              <div key={s.codigo} className="mb-2">
                <div className="d-flex justify-content-between small"><Segmento codigo={s.codigo} /><span>{s.clientes}</span></div>
                <div className="ac-barra mt-1" style={{ width: `${(s.clientes / maxSeg) * 100}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card ac-tarjeta p-3 h-100">
            <h2 className="h6">Consumo por área en el periodo</h2>
            {porArea.length === 0 ? <p className="small text-muted mb-0">Sin visitas en el periodo.</p> : (
              <div className="table-responsive"><table className="table table-sm mb-0">
                <thead><tr><th>Área</th><th className="text-end">Visitas</th><th className="text-end">Consumo</th></tr></thead>
                <tbody>
                  {porArea.map(a => (
                    <tr key={a.area}><td>{nombreArea(a.area)}</td><td className="text-end">{a.visitas}</td><td className="text-end">{soles(a.gasto)}</td></tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card ac-tarjeta p-3 h-100">
            <h2 className="h6">Clientes más activos del periodo</h2>
            {topClientes.length === 0 ? <p className="small text-muted mb-0">Sin visitas en el periodo.</p> : (
              <div className="table-responsive"><table className="table table-sm mb-0">
                <thead><tr><th>#</th><th>Cliente</th><th>Segmento</th><th className="text-end">Visitas</th><th className="text-end">Consumo</th></tr></thead>
                <tbody>
                  {topClientes.map((c, i) => (
                    <tr key={c.id}><td>{i + 1}</td><td><Link to={`/clientes/${c.id}`}>{c.cliente}</Link></td><td><Segmento codigo={c.segmento} /></td>
                      <td className="text-end">{c.visitas}</td><td className="text-end text-nowrap">{soles(c.gasto)}</td></tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card ac-tarjeta p-3 h-100">
            <h2 className="h6">Promociones más exitosas</h2>
            {promociones.length === 0 ? <p className="text-muted small mb-0">Aún no hay promociones.</p> : (
              <div className="table-responsive"><table className="table table-sm mb-0">
                <thead><tr><th>Promoción</th><th className="text-end">Enviadas</th><th className="text-end">Usadas</th><th className="text-end">Efectividad</th></tr></thead>
                <tbody>
                  {promociones.map(p => (
                    <tr key={p.id}><td>{p.titulo}</td><td className="text-end">{p.enviados}</td><td className="text-end">{p.usados}</td><td className="text-end">{p.efectividad} %</td></tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>
        </div>
      </div>
      <p className="small text-muted mt-3">Actualizado: {new Date(datos.generado).toLocaleString('es-PE')}</p>
    </>
  );
}
