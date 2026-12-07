// Punto de entrada: inicia el servidor y programa la segmentación diaria (RF-10)
require('dotenv').config();
const app = require('./app');
const { recalcularSegmentos, finalizarVencidas } = require('./servicios/segmentar');

const PUERTO = Number(process.env.PORT || 3000);
const UN_DIA = 24 * 60 * 60 * 1000;

// Tareas automáticas diarias (RF-10): recalcular segmentos y finalizar promociones vencidas
async function segmentarYRegistrar() {
  try {
    const r = await recalcularSegmentos();
    console.log(`[segmentación] ${r.clientes} clientes recalculados`, r.porSegmento);
    const vencidas = await finalizarVencidas();
    console.log(`[promociones] ${vencidas} promoción(es) vencida(s) pasaron a finalizada`);
  } catch (err) {
    console.error('[tarea diaria] error:', err.message);
  }
}

app.listen(PUERTO, () => {
  console.log(`Atlantic City CRM escuchando en http://localhost:${PUERTO}`);
  segmentarYRegistrar();                    // al iniciar
  setInterval(segmentarYRegistrar, UN_DIA); // y luego cada 24 horas
});
