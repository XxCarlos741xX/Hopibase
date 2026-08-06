/* ===========================================================
   availability.js — Disponibilidad horaria de los doctores.
   Modelo: franjas recurrentes por día de la semana. De ahí se derivan
   las franjas concretas ("slots") que ve el paciente para una fecha.
   =========================================================== */

const Disponibilidad = {
  listar() {
    return Storage.leer(CLAVES.DISPONIBILIDAD, []);
  },

  /** Franjas de un doctor, ordenadas por día y hora. */
  deDoctor(doctorId) {
    return this.listar()
      .filter((d) => d.doctorId === doctorId)
      .sort((a, b) => a.diaSemana - b.diaSemana || UI.aMinutos(a.horaInicio) - UI.aMinutos(b.horaInicio));
  },

  crear(doctorId, datos) {
    const dia = Number(datos.diaSemana);
    const ini = UI.aMinutos(datos.horaInicio);
    const fin = UI.aMinutos(datos.horaFin);
    const dur = Number(datos.duracionMin);

    if (!dia || dia < 1 || dia > 7) return { ok: false, mensaje: 'Selecciona un día de la semana.' };
    if (isNaN(ini) || isNaN(fin)) return { ok: false, mensaje: 'Indica hora de inicio y de fin.' };
    if (fin <= ini) return { ok: false, mensaje: 'La hora de fin debe ser posterior a la de inicio.' };
    if (![15, 20, 30, 45, 60].includes(dur)) return { ok: false, mensaje: 'Selecciona una duración de consulta válida.' };
    if (fin - ini < dur) return { ok: false, mensaje: 'La franja es más corta que una consulta.' };

    // Dos franjas del mismo doctor el mismo día no pueden solaparse.
    const choque = this.deDoctor(doctorId).find(
      (d) => d.diaSemana === dia && ini < UI.aMinutos(d.horaFin) && fin > UI.aMinutos(d.horaInicio)
    );
    if (choque) {
      return { ok: false, mensaje: `Ya tienes una franja el ${DIAS_SEMANA[dia]} de ${choque.horaInicio} a ${choque.horaFin}.` };
    }

    const franja = {
      id: Storage.nuevoId('DIS'),
      doctorId,
      diaSemana: dia,
      horaInicio: datos.horaInicio,
      horaFin: datos.horaFin,
      duracionMin: dur
    };

    const lista = this.listar();
    lista.push(franja);
    Storage.guardar(CLAVES.DISPONIBILIDAD, lista);
    return { ok: true, mensaje: `Disponibilidad agregada: ${DIAS_SEMANA[dia]} ${franja.horaInicio}–${franja.horaFin}.`, datos: franja };
  },

  eliminar(id) {
    const lista = this.listar();
    if (!lista.some((d) => d.id === id)) return { ok: false, mensaje: 'La franja ya no existe.' };
    Storage.guardar(CLAVES.DISPONIBILIDAD, lista.filter((d) => d.id !== id));
    return { ok: true, mensaje: 'Franja eliminada.' };
  },

  /**
   * Devuelve las franjas de atención de un doctor para una fecha concreta:
   *   [{ hora: '08:30', horaFin: '09:00', ocupada: false }, ...]
   * Se descartan las horas ya pasadas si la fecha es hoy.
   */
  franjasDeFecha(doctorId, fechaISO) {
    const dia = UI.diaSemana(fechaISO);
    if (!dia) return [];

    const citasDelDia = Citas.listar().filter(
      (c) => c.doctorId === doctorId && c.fecha === fechaISO && ['pendiente', 'confirmada'].includes(c.estado)
    );

    const esHoy = fechaISO === UI.hoyISO();
    const ahora = new Date().getHours() * 60 + new Date().getMinutes();

    const resultado = [];
    this.deDoctor(doctorId)
      .filter((f) => f.diaSemana === dia)
      .forEach((f) => {
        const fin = UI.aMinutos(f.horaFin);
        for (let t = UI.aMinutos(f.horaInicio); t + f.duracionMin <= fin; t += f.duracionMin) {
          if (esHoy && t <= ahora) continue; // no se agenda hacia atrás
          const hora = UI.aHora(t);
          const horaFin = UI.aHora(t + f.duracionMin);
          const ocupada = citasDelDia.some(
            (c) => t < UI.aMinutos(c.horaFin) && (t + f.duracionMin) > UI.aMinutos(c.hora)
          );
          resultado.push({ hora, horaFin, ocupada, duracionMin: f.duracionMin });
        }
      });

    return resultado.sort((a, b) => UI.aMinutos(a.hora) - UI.aMinutos(b.hora));
  }
};
