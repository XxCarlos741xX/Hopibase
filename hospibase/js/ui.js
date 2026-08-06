/* ===========================================================
   ui.js — Helpers de presentación reutilizables por todas las vistas:
   avisos, formato de fechas/horas, badges de estado y escape de texto.
   =========================================================== */

const DIAS_SEMANA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const ESTADOS_CITA = ['pendiente', 'confirmada', 'atendida', 'cancelada'];

const UI = {
  /**
   * Muestra un aviso flotante. Se usa para éxito y para error, de modo
   * que el usuario siempre recibe respuesta a lo que acaba de hacer.
   * tipo: 'exito' | 'error' | 'info'
   */
  aviso(mensaje, tipo = 'info') {
    let cont = document.getElementById('hb-avisos');
    if (!cont) {
      cont = document.createElement('div');
      cont.id = 'hb-avisos';
      document.body.appendChild(cont);
    }
    const clases = { exito: 'alert-success', error: 'alert-danger', info: 'alert-secondary' };
    const div = document.createElement('div');
    div.className = `alert ${clases[tipo] || clases.info} alert-dismissible shadow-sm`;
    div.setAttribute('role', 'alert');
    div.innerHTML = `${UI.escapar(mensaje)}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>`;
    cont.appendChild(div);
    setTimeout(() => div.remove(), 4500);
  },

  /** Evita inyección de HTML al pintar datos escritos por el usuario. */
  escapar(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  },

  /** Badge de color según el estado de la cita. */
  badgeEstado(estado) {
    return `<span class="hb-estado hb-estado--${estado}">${estado}</span>`;
  },

  /** '2026-08-12' -> 'mié 12 ago 2026' (sin depender de la zona horaria). */
  fechaLegible(iso) {
    const d = UI.fechaLocal(iso);
    if (!d) return '—';
    return d.toLocaleDateString('es-CO', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  },

  /**
   * Convierte 'YYYY-MM-DD' en un Date local.
   * new Date('2026-08-12') lo interpreta como UTC y en Colombia (UTC-5)
   * retrocede un día; por eso se parsea a mano.
   */
  fechaLocal(iso) {
    if (!iso || typeof iso !== 'string') return null;
    const [a, m, d] = iso.split('-').map(Number);
    if (!a || !m || !d) return null;
    return new Date(a, m - 1, d);
  },

  /** Fecha de hoy en formato 'YYYY-MM-DD' local. */
  hoyISO() {
    const h = new Date();
    return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  },

  /** Día de la semana 1=lunes ... 7=domingo. */
  diaSemana(iso) {
    const d = UI.fechaLocal(iso);
    if (!d) return 0;
    return d.getDay() === 0 ? 7 : d.getDay();
  },

  /** '08:30' -> 510 minutos. */
  aMinutos(hora) {
    const [h, m] = String(hora).split(':').map(Number);
    return h * 60 + m;
  },

  /** 510 -> '08:30'. */
  aHora(minutos) {
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  },

  /** Bloque de estado vacío: dice qué hacer, no sólo que no hay nada. */
  vacio(mensaje) {
    return `<div class="hb-vacio">${UI.escapar(mensaje)}</div>`;
  },

  /** Pinta la barra superior con el nombre y rol de quien inició sesión. */
  pintarBarra(usuario) {
    const cont = document.getElementById('hb-usuario-activo');
    if (!cont || !usuario) return;
    cont.innerHTML = `
      <span class="text-end lh-sm d-none d-sm-block">
        <strong class="d-block">${UI.escapar(usuario.nombre)}</strong>
        <span class="hb-eyebrow">${UI.escapar(usuario.rol)}</span>
      </span>`;
  }
};
