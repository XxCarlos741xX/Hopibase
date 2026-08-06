/* ===========================================================
   appointments.js — CRUD de citas médicas.
   Reglas de negocio centralizadas aquí:
     · no se solapan citas del mismo doctor ni del mismo paciente
     · el cambio de estado depende del rol de quien lo solicita
   =========================================================== */

/**
 * Matriz de transiciones: qué estados puede fijar cada rol partiendo
 * del estado actual. Un paciente nunca puede "confirmar" ni "atender".
 */
const TRANSICIONES = {
  administrador: {
    pendiente: ['confirmada', 'atendida', 'cancelada'],
    confirmada: ['pendiente', 'atendida', 'cancelada'],
    atendida: ['confirmada'],
    cancelada: ['pendiente']
  },
  doctor: {
    pendiente: ['confirmada', 'cancelada'],
    confirmada: ['atendida', 'cancelada'],
    atendida: [],
    cancelada: []
  },
  paciente: {
    pendiente: ['cancelada'],
    confirmada: ['cancelada'],
    atendida: [],
    cancelada: []
  }
};

// Longitud máxima de la nota de atención que escribe el doctor.
const LIMITE_NOTA = 500;

const Citas = {
  listar() {
    return Storage.leer(CLAVES.CITAS, []);
  },

  porId(id) {
    return this.listar().find((c) => c.id === id) || null;
  },

  /**
   * Lista con filtros opcionales:
   * { doctorId, pacienteId, estado, desde, hasta, texto }
   * Ordenadas de la más próxima a la más lejana.
   */
  buscar(filtros = {}) {
    let lista = this.listar();

    if (filtros.doctorId) lista = lista.filter((c) => c.doctorId === filtros.doctorId);
    if (filtros.pacienteId) lista = lista.filter((c) => c.pacienteId === filtros.pacienteId);
    if (filtros.estado) lista = lista.filter((c) => c.estado === filtros.estado);
    if (filtros.desde) lista = lista.filter((c) => c.fecha >= filtros.desde);
    if (filtros.hasta) lista = lista.filter((c) => c.fecha <= filtros.hasta);

    if (filtros.texto) {
      const t = filtros.texto.toLowerCase();
      lista = lista.filter((c) => {
        const paciente = Usuarios.nombreDe(c.pacienteId).toLowerCase();
        const doctor = Usuarios.nombreDe(c.doctorId).toLowerCase();
        return paciente.includes(t) || doctor.includes(t) ||
               (c.motivo || '').toLowerCase().includes(t) ||
               (c.notaAtencion || '').toLowerCase().includes(t);
      });
    }

    return lista.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  },

  /** True si el doctor o el paciente ya tienen algo en ese rango horario. */
  haySolape(doctorId, pacienteId, fecha, hora, horaFin, ignorarId = null) {
    const ini = UI.aMinutos(hora);
    const fin = UI.aMinutos(horaFin);
    return this.listar().some((c) => {
      if (c.id === ignorarId) return false;
      if (c.fecha !== fecha) return false;
      if (!['pendiente', 'confirmada'].includes(c.estado)) return false; // canceladas liberan el cupo
      if (c.doctorId !== doctorId && c.pacienteId !== pacienteId) return false;
      return ini < UI.aMinutos(c.horaFin) && fin > UI.aMinutos(c.hora);
    });
  },

  crear(datos) {
    const { pacienteId, doctorId, fecha, hora, duracionMin, motivo } = datos;

    if (!pacienteId || !doctorId) return { ok: false, mensaje: 'Falta el paciente o el doctor.' };
    if (!fecha) return { ok: false, mensaje: 'Selecciona una fecha.' };
    if (!hora) return { ok: false, mensaje: 'Selecciona una hora disponible.' };
    if (fecha < UI.hoyISO()) return { ok: false, mensaje: 'No puedes agendar en una fecha pasada.' };
    if (!String(motivo || '').trim()) return { ok: false, mensaje: 'Describe brevemente el motivo de la consulta.' };
    if (String(motivo).trim().length > 200) return { ok: false, mensaje: 'El motivo no debe superar 200 caracteres.' };

    const doctor = Usuarios.porId(doctorId);
    if (!doctor || doctor.rol !== 'doctor') return { ok: false, mensaje: 'El profesional seleccionado no está disponible.' };

    const dur = Number(duracionMin) || 30;
    const horaFin = UI.aHora(UI.aMinutos(hora) + dur);

    // La hora debe existir dentro de la disponibilidad publicada por el doctor.
    const franja = Disponibilidad.franjasDeFecha(doctorId, fecha).find((f) => f.hora === hora);
    if (!franja) return { ok: false, mensaje: 'Esa hora ya no está disponible. Vuelve a elegir una franja.' };

    if (this.haySolape(doctorId, pacienteId, fecha, hora, horaFin)) {
      return { ok: false, mensaje: 'La hora se cruza con otra cita activa. Elige otra franja.' };
    }

    const cita = {
      id: Storage.nuevoId('CIT'),
      pacienteId,
      doctorId,
      fecha,
      hora,
      horaFin,
      duracionMin: dur,
      motivo: String(motivo).trim(),
      estado: 'pendiente',
      notaAtencion: '', // la escribe el doctor al marcarla atendida
      atendidaEn: null,
      creadaEn: new Date().toISOString(),
      historial: [{ estado: 'pendiente', fecha: new Date().toISOString(), por: pacienteId }]
    };

    const lista = this.listar();
    lista.push(cita);
    if (!Storage.guardar(CLAVES.CITAS, lista)) {
      return { ok: false, mensaje: 'No se pudo guardar la cita: el almacenamiento del navegador está lleno.' };
    }
    return { ok: true, mensaje: `Cita solicitada para el ${UI.fechaLegible(fecha)} a las ${hora}.`, datos: cita };
  },

  /** Estados a los que un rol puede mover una cita desde su estado actual. */
  transicionesPosibles(cita, rol) {
    return (TRANSICIONES[rol] && TRANSICIONES[rol][cita.estado]) || [];
  },

  /**
   * Cambia el estado validando permisos por rol y pertenencia:
   * un doctor sólo toca sus citas, un paciente sólo las suyas.
   *
   * `opciones.nota` es la nota de la revisión que el doctor escribe al
   * marcar la cita como atendida. Es opcional: si llega vacía la cita se
   * cierra igual. Para volverla obligatoria, basta con rechazar aquí las
   * notas de longitud cero.
   */
  cambiarEstado(id, nuevoEstado, usuario, opciones = {}) {
    const lista = this.listar();
    const i = lista.findIndex((c) => c.id === id);
    if (i === -1) return { ok: false, mensaje: 'La cita ya no existe.' };

    const cita = lista[i];
    if (!ESTADOS_CITA.includes(nuevoEstado)) return { ok: false, mensaje: 'Estado no válido.' };

    if (usuario.rol === 'doctor' && cita.doctorId !== usuario.id) {
      return { ok: false, mensaje: 'Sólo puedes modificar las citas asignadas a ti.' };
    }
    if (usuario.rol === 'paciente' && cita.pacienteId !== usuario.id) {
      return { ok: false, mensaje: 'Sólo puedes modificar tus propias citas.' };
    }

    if (!this.transicionesPosibles(cita, usuario.rol).includes(nuevoEstado)) {
      return { ok: false, mensaje: `Como ${usuario.rol} no puedes pasar una cita de "${cita.estado}" a "${nuevoEstado}".` };
    }

    // Al reactivar una cita cancelada hay que verificar que el cupo siga libre.
    if (['pendiente', 'confirmada'].includes(nuevoEstado) && !['pendiente', 'confirmada'].includes(cita.estado)) {
      if (this.haySolape(cita.doctorId, cita.pacienteId, cita.fecha, cita.hora, cita.horaFin, cita.id)) {
        return { ok: false, mensaje: 'Ese horario ya fue ocupado por otra cita.' };
      }
    }

    // Nota de la revisión: sólo tiene sentido al dar por atendida la cita.
    if (nuevoEstado === 'atendida') {
      const nota = String(opciones.nota || '').trim();
      if (nota.length > LIMITE_NOTA) {
        return { ok: false, mensaje: `La nota no debe superar ${LIMITE_NOTA} caracteres.` };
      }
      cita.notaAtencion = nota;
      cita.atendidaEn = new Date().toISOString();
    }

    cita.estado = nuevoEstado;
    cita.historial = cita.historial || [];
    cita.historial.push({ estado: nuevoEstado, fecha: new Date().toISOString(), por: usuario.id });
    lista[i] = cita;
    Storage.guardar(CLAVES.CITAS, lista);
    return { ok: true, mensaje: `Cita marcada como ${nuevoEstado}.`, datos: cita };
  },

  /**
   * Corrige o completa la nota de una cita ya atendida, sin volver a
   * cambiar su estado. Reservada al doctor que la atendió.
   */
  guardarNota(id, nota, usuario) {
    const lista = this.listar();
    const i = lista.findIndex((c) => c.id === id);
    if (i === -1) return { ok: false, mensaje: 'La cita ya no existe.' };

    const cita = lista[i];
    if (usuario.rol !== 'doctor' || cita.doctorId !== usuario.id) {
      return { ok: false, mensaje: 'Sólo el doctor que atendió la cita puede editar su nota.' };
    }
    if (cita.estado !== 'atendida') {
      return { ok: false, mensaje: 'La nota se registra al marcar la cita como atendida.' };
    }

    const texto = String(nota || '').trim();
    if (texto.length > LIMITE_NOTA) {
      return { ok: false, mensaje: `La nota no debe superar ${LIMITE_NOTA} caracteres.` };
    }

    cita.notaAtencion = texto;
    lista[i] = cita;
    Storage.guardar(CLAVES.CITAS, lista);
    return { ok: true, mensaje: 'Nota de atención actualizada.', datos: cita };
  },

  /** Borrado definitivo: reservado al administrador. */
  eliminar(id, usuario) {
    if (usuario.rol !== 'administrador') {
      return { ok: false, mensaje: 'Sólo el administrador puede eliminar citas del registro.' };
    }
    const lista = this.listar();
    if (!lista.some((c) => c.id === id)) return { ok: false, mensaje: 'La cita ya no existe.' };
    Storage.guardar(CLAVES.CITAS, lista.filter((c) => c.id !== id));
    return { ok: true, mensaje: 'Cita eliminada del registro.' };
  },

  /** Conteo por estado, para los indicadores del panel administrativo. */
  resumen() {
    const lista = this.listar();
    const conteo = { total: lista.length };
    ESTADOS_CITA.forEach((e) => { conteo[e] = lista.filter((c) => c.estado === e).length; });
    return conteo;
  }
};
