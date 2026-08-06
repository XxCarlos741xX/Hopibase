/* ===========================================================
   users.js — CRUD de usuarios (administrador, doctor, paciente).
   Todas las operaciones devuelven { ok, mensaje, datos } para que la
   vista decida cómo mostrar el resultado sin conocer la lógica interna.
   =========================================================== */

const ROLES = ['administrador', 'doctor', 'paciente'];

const Usuarios = {
  listar() {
    return Storage.leer(CLAVES.USUARIOS, []);
  },

  porId(id) {
    return this.listar().find((u) => u.id === id) || null;
  },

  porEmail(email) {
    const buscado = String(email || '').trim().toLowerCase();
    return this.listar().find((u) => u.email.toLowerCase() === buscado) || null;
  },

  porRol(rol) {
    return this.listar().filter((u) => u.rol === rol);
  },

  /** Nombre para mostrar; si el usuario fue eliminado no rompe la tabla. */
  nombreDe(id) {
    const u = this.porId(id);
    return u ? u.nombre : 'Usuario eliminado';
  },

  /**
   * Valida los campos de un usuario. `idActual` se pasa al editar para
   * que el propio registro no cuente como duplicado de sí mismo.
   */
  validar(datos, idActual = null) {
    const errores = [];
    const nombre = String(datos.nombre || '').trim();
    const email = String(datos.email || '').trim().toLowerCase();
    const documento = String(datos.documento || '').trim();
    const telefono = String(datos.telefono || '').trim();

    if (nombre.length < 3) errores.push('El nombre debe tener al menos 3 caracteres.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errores.push('El correo no tiene un formato válido.');
    if (!/^\d{6,15}$/.test(documento)) errores.push('El documento debe tener entre 6 y 15 dígitos.');
    if (telefono && !/^\d{7,15}$/.test(telefono)) errores.push('El teléfono debe tener entre 7 y 15 dígitos.');
    if (!ROLES.includes(datos.rol)) errores.push('Selecciona un rol válido.');
    if (datos.rol === 'doctor' && !String(datos.especialidad || '').trim()) {
      errores.push('Un doctor necesita especialidad.');
    }

    // La contraseña sólo es obligatoria al crear; al editar puede dejarse vacía.
    if (!idActual || datos.clave) {
      const clave = String(datos.clave || '');
      if (clave.length < 6) errores.push('La contraseña debe tener al menos 6 caracteres.');
      if (!/\d/.test(clave)) errores.push('La contraseña debe incluir al menos un número.');
    }

    // Duplicados: correo y documento son identificadores únicos del sistema.
    const otros = this.listar().filter((u) => u.id !== idActual);
    if (otros.some((u) => u.email.toLowerCase() === email)) errores.push('Ya existe un usuario con ese correo.');
    if (otros.some((u) => u.documento === documento)) errores.push('Ya existe un usuario con ese documento.');

    return errores;
  },

  crear(datos) {
    const errores = this.validar(datos);
    if (errores.length) return { ok: false, mensaje: errores.join(' ') };

    const usuario = {
      id: Storage.nuevoId('USR'),
      nombre: String(datos.nombre).trim(),
      documento: String(datos.documento).trim(),
      email: String(datos.email).trim().toLowerCase(),
      telefono: String(datos.telefono || '').trim(),
      rol: datos.rol,
      especialidad: datos.rol === 'doctor' ? String(datos.especialidad).trim() : '',
      clave: hashClave(String(datos.clave)),
      creadoEn: new Date().toISOString()
    };

    const lista = this.listar();
    lista.push(usuario);
    if (!Storage.guardar(CLAVES.USUARIOS, lista)) {
      return { ok: false, mensaje: 'No se pudo guardar el usuario: el almacenamiento del navegador está lleno.' };
    }
    return { ok: true, mensaje: `Usuario ${usuario.nombre} creado.`, datos: usuario };
  },

  actualizar(id, datos) {
    const lista = this.listar();
    const i = lista.findIndex((u) => u.id === id);
    if (i === -1) return { ok: false, mensaje: 'El usuario ya no existe.' };

    const errores = this.validar(datos, id);
    if (errores.length) return { ok: false, mensaje: errores.join(' ') };

    // Regla de seguridad: no dejar el sistema sin ningún administrador.
    if (lista[i].rol === 'administrador' && datos.rol !== 'administrador') {
      const admins = lista.filter((u) => u.rol === 'administrador');
      if (admins.length === 1) {
        return { ok: false, mensaje: 'No puedes quitar el rol al único administrador del sistema.' };
      }
    }

    lista[i] = {
      ...lista[i],
      nombre: String(datos.nombre).trim(),
      documento: String(datos.documento).trim(),
      email: String(datos.email).trim().toLowerCase(),
      telefono: String(datos.telefono || '').trim(),
      rol: datos.rol,
      especialidad: datos.rol === 'doctor' ? String(datos.especialidad).trim() : '',
      // Si el campo de contraseña quedó vacío, se conserva la anterior.
      clave: datos.clave ? hashClave(String(datos.clave)) : lista[i].clave
    };

    Storage.guardar(CLAVES.USUARIOS, lista);
    return { ok: true, mensaje: 'Cambios guardados.', datos: lista[i] };
  },

  /**
   * Elimina un usuario y, en cascada, sus citas y disponibilidades,
   * para no dejar registros huérfanos apuntando a un id inexistente.
   */
  eliminar(id) {
    const lista = this.listar();
    const usuario = lista.find((u) => u.id === id);
    if (!usuario) return { ok: false, mensaje: 'El usuario ya no existe.' };

    if (usuario.rol === 'administrador' && lista.filter((u) => u.rol === 'administrador').length === 1) {
      return { ok: false, mensaje: 'No puedes eliminar al único administrador del sistema.' };
    }

    const sesion = Storage.leer(CLAVES.SESION, null);
    if (sesion && sesion.usuarioId === id) {
      return { ok: false, mensaje: 'No puedes eliminar la cuenta con la que iniciaste sesión.' };
    }

    Storage.guardar(CLAVES.USUARIOS, lista.filter((u) => u.id !== id));

    const citas = Storage.leer(CLAVES.CITAS, []);
    Storage.guardar(CLAVES.CITAS, citas.filter((c) => c.pacienteId !== id && c.doctorId !== id));

    const disp = Storage.leer(CLAVES.DISPONIBILIDAD, []);
    Storage.guardar(CLAVES.DISPONIBILIDAD, disp.filter((d) => d.doctorId !== id));

    return { ok: true, mensaje: `${usuario.nombre} y sus registros asociados fueron eliminados.` };
  }
};
