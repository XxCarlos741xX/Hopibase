/* ===========================================================
   storage.js — Única puerta de entrada a localStorage.
   Ningún otro archivo llama a localStorage directamente: así, si
   mañana se cambia a una API real, sólo se reescribe este módulo.
   =========================================================== */

// Claves con prefijo "hb_" para no chocar con otras apps del mismo origen.
const CLAVES = {
  USUARIOS: 'hb_usuarios',
  CITAS: 'hb_citas',
  DISPONIBILIDAD: 'hb_disponibilidades',
  SESION: 'hb_sesion',
  SEMILLA: 'hb_semilla_v1'
};

const Storage = {
  /**
   * Comprueba que el navegador permita escribir en localStorage
   * (modo privado de Safari, cookies bloqueadas, etc.).
   */
  disponible() {
    try {
      const prueba = '__hb_test__';
      localStorage.setItem(prueba, '1');
      localStorage.removeItem(prueba);
      return true;
    } catch (e) {
      return false;
    }
  },

  /**
   * Lee y deserializa un valor. Si la clave no existe o el JSON está
   * corrupto devuelve el valor por defecto en lugar de romper la vista.
   */
  leer(clave, porDefecto = []) {
    try {
      const crudo = localStorage.getItem(clave);
      if (crudo === null) return porDefecto;
      return JSON.parse(crudo);
    } catch (e) {
      console.error(`No se pudo leer "${clave}" de localStorage:`, e);
      return porDefecto;
    }
  },

  /** Serializa y guarda. Devuelve false si la cuota está llena. */
  guardar(clave, valor) {
    try {
      localStorage.setItem(clave, JSON.stringify(valor));
      return true;
    } catch (e) {
      console.error(`No se pudo guardar "${clave}" en localStorage:`, e);
      return false;
    }
  },

  eliminar(clave) {
    localStorage.removeItem(clave);
  },

  /** Borra sólo los datos de esta aplicación, no todo el origen. */
  reiniciar() {
    Object.values(CLAVES).forEach((c) => localStorage.removeItem(c));
  },

  /** Identificador legible y único: USR-lx3k9a2f */
  nuevoId(prefijo) {
    return `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }
};

/* -----------------------------------------------------------
   Hash de contraseña (djb2).
   AVISO: esto NO es seguridad real. Todo vive en el navegador del
   usuario, así que cualquiera puede leerlo. Se usa sólo para no
   dejar contraseñas en texto plano dentro de localStorage y para
   dejar el punto de extensión listo si algún día hay backend.
   ----------------------------------------------------------- */
function hashClave(texto) {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) {
    h = (h * 33) ^ texto.charCodeAt(i);
  }
  return (h >>> 0).toString(16);
}

/* -----------------------------------------------------------
   Datos semilla: se cargan una sola vez para que la app sea
   navegable desde el primer arranque.
   ----------------------------------------------------------- */
function sembrarDatosIniciales() {
  if (Storage.leer(CLAVES.SEMILLA, null)) return; // ya se sembró antes

  const usuarios = [
    {
      id: 'USR-admin',
      nombre: 'Ana Restrepo',
      documento: '1017234567',
      email: 'admin@hospibase.co',
      telefono: '3001112233',
      rol: 'administrador',
      especialidad: '',
      clave: hashClave('Admin123'),
      creadoEn: new Date().toISOString()
    },
    {
      id: 'USR-doc1',
      nombre: 'Dr. Julián Mesa',
      documento: '7123456',
      email: 'julian.mesa@hospibase.co',
      telefono: '3012223344',
      rol: 'doctor',
      especialidad: 'Medicina general',
      clave: hashClave('Doctor123'),
      creadoEn: new Date().toISOString()
    },
    {
      id: 'USR-doc2',
      nombre: 'Dra. Camila Ortiz',
      documento: '43987654',
      email: 'camila.ortiz@hospibase.co',
      telefono: '3023334455',
      rol: 'doctor',
      especialidad: 'Pediatría',
      clave: hashClave('Doctor123'),
      creadoEn: new Date().toISOString()
    },
    {
      id: 'USR-pac1',
      nombre: 'Carlos Zapata',
      documento: '1020304050',
      email: 'carlos.zapata@correo.co',
      telefono: '3044445566',
      rol: 'paciente',
      especialidad: '',
      clave: hashClave('Paciente123'),
      creadoEn: new Date().toISOString()
    }
  ];

  // Disponibilidad recurrente por día de semana (1 = lunes ... 7 = domingo)
  const disponibilidades = [
    { id: 'DIS-1', doctorId: 'USR-doc1', diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', duracionMin: 30 },
    { id: 'DIS-2', doctorId: 'USR-doc1', diaSemana: 3, horaInicio: '14:00', horaFin: '18:00', duracionMin: 30 },
    { id: 'DIS-3', doctorId: 'USR-doc1', diaSemana: 5, horaInicio: '08:00', horaFin: '12:00', duracionMin: 30 },
    { id: 'DIS-4', doctorId: 'USR-doc2', diaSemana: 2, horaInicio: '09:00', horaFin: '13:00', duracionMin: 20 },
    { id: 'DIS-5', doctorId: 'USR-doc2', diaSemana: 4, horaInicio: '09:00', horaFin: '13:00', duracionMin: 20 }
  ];

  Storage.guardar(CLAVES.USUARIOS, usuarios);
  Storage.guardar(CLAVES.CITAS, []);
  Storage.guardar(CLAVES.DISPONIBILIDAD, disponibilidades);
  Storage.guardar(CLAVES.SEMILLA, { cargada: true, fecha: new Date().toISOString() });
}
