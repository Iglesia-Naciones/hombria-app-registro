/**************************************************************
 * HOMBRÍA AL MÁXIMO | APP DE REGISTRO DE ASISTENCIA
 * Backend Google Apps Script
 *
 * Fuente de verdad:
 * - MASTER!I:I valida el # de registro.
 * - Registro_Asistencia recibe ID_Registro | Fecha | Hora | Campus.
 * - Configuracion_Registro define una jornada por fila y SOLO el
 *   propietario del documento puede editar esta pestaña protegida.
 *
 * Zona horaria: America/Mexico_City.
 **************************************************************/

const REGISTRO_CONFIG = Object.freeze({
  HOJA_REGISTRO: 'Registro_Asistencia',
  HOJA_MASTER: 'MASTER',
  HOJA_CONFIGURACION: 'Configuracion_Registro',
  COLUMNA_ID_MASTER: 9, // I = ID ÚNICO / # de registro
  FILA_ENCABEZADOS: 1,
  ENCABEZADOS_REGISTRO: ['ID_Registro', 'Fecha', 'Hora', 'Campus'],
  ENCABEZADOS_CONFIG: ['Activo', 'Fecha', 'Campus', 'Hora_Inicio', 'Hora_Limite_Continuar', 'Hora_Cierre'],
  CAMPUS_VALIDOS: ['Puebla', 'Huejotzingo'],
  ZONA_HORARIA: 'America/Mexico_City'
});

/** Obtiene el ID del documento desde Script Properties (no se publica en GitHub). */
function obtenerSpreadsheetId_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Falta configurar la propiedad de secuencia de comandos SPREADSHEET_ID.');
  return id.trim();
}

/**
 * API JSONP para GitHub Pages.
 * Todas las llamadas requieren el token privado API_TOKEN.
 */
function doGet(e) {
  const parametros = (e && e.parameter) ? e.parameter : {};
  const callback = String(parametros.callback || '');

  if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
    return ContentService.createTextOutput('Solicitud no válida.');
  }

  let resultado;
  try {
    if (!validarTokenAPI_(parametros.token)) {
      resultado = {
        ok: false,
        codigo: 'NO_AUTORIZADO',
        mensaje: 'Código de acceso incorrecto. Solicita acceso al administrador.'
      };
    } else {
      switch (String(parametros.action || '')) {
        case 'obtenerEstadoHorario':
          resultado = obtenerEstadoHorario(parametros.campus || '');
          break;

        case 'iniciarRegistro':
          resultado = iniciarRegistro(parametros.campus);
          break;

        case 'guardarAsistencia':
          resultado = guardarAsistencia(parametros.qrLeido, parametros.campus);
          break;

        case 'descargarRegistrosDelDia':
          resultado = descargarRegistrosDelDia();
          break;

        default:
          resultado = {
            ok: false,
            codigo: 'ACCION_INVALIDA',
            mensaje: 'La acción solicitada no existe.'
          };
      }
    }
  } catch (error) {
    console.error(error);
    resultado = {
      ok: false,
      codigo: 'ERROR_SERVIDOR',
      mensaje: error && error.message ? error.message : 'Ocurrió un error en el servidor.'
    };
  }

  const json = JSON.stringify(resultado)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  return ContentService
    .createTextOutput(callback + '(' + json + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

/**
 * Ejecuta UNA sola vez para generar la clave privada que usará la app de GitHub.
 * Después de ejecutarla, copia el valor mostrado en el registro de ejecución.
 * No publiques ni compartas esta clave en el repositorio.
 */
function generarTokenAPI() {
  const token = Utilities.getUuid().replace(/-/g, '') +
    Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('API_TOKEN', token);
  console.log('API_TOKEN (guárdalo de forma privada): ' + token);
  return token;
}

/** Compara el token enviado por la app con la propiedad privada del proyecto. */
function validarTokenAPI_(tokenRecibido) {
  const tokenGuardado = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  if (!tokenGuardado || !tokenRecibido) return false;

  const recibido = String(tokenRecibido);
  if (recibido.length !== tokenGuardado.length) return false;

  let diferencia = 0;
  for (let i = 0; i < tokenGuardado.length; i++) {
    diferencia |= tokenGuardado.charCodeAt(i) ^ recibido.charCodeAt(i);
  }
  return diferencia === 0;
}

/** Prepara la pestaña de horarios y aplica protección de propietario. */
function prepararConfiguracionRegistro() {
  const ss = SpreadsheetApp.openById(obtenerSpreadsheetId_());
  const hoja = obtenerHojaConfiguracion_(ss);
  configurarFormatoHojaHorarios_(hoja, false);
  protegerConfiguracionSoloPropietario_(hoja);
  return {
    ok: true,
    hoja: REGISTRO_CONFIG.HOJA_CONFIGURACION,
    mensaje: 'Configuración lista. Agrega una fila por reunión y campus.'
  };
}

/** Entrega los recursos de marca originales y la hora del servidor. */
function obtenerDatosIniciales() {
  return {
    fondoDataUrl: BRAND_ASSETS.FONDO,
    logoDataUrl: BRAND_ASSETS.LOGO,
    iconoDataUrl: BRAND_ASSETS.ICONO,
    estado: obtenerEstadoHorario_('')
  };
}

/** Estado horario público. Al consultar dentro de Registro se envía el campus. */
function obtenerEstadoHorario(campus) {
  return obtenerEstadoHorario_(campus || '');
}

function obtenerEstadoHorario_(campus) {
  const ahora = new Date();
  const fechaISO = Utilities.formatDate(ahora, REGISTRO_CONFIG.ZONA_HORARIA, 'yyyy-MM-dd');
  const horaTexto = Utilities.formatDate(ahora, REGISTRO_CONFIG.ZONA_HORARIA, 'hh:mm:ss a');
  const minutos = Number(Utilities.formatDate(ahora, REGISTRO_CONFIG.ZONA_HORARIA, 'H')) * 60 +
    Number(Utilities.formatDate(ahora, REGISTRO_CONFIG.ZONA_HORARIA, 'm'));

  const estado = {
    timestamp: ahora.getTime(),
    horaTexto: horaTexto,
    fechaTexto: Utilities.formatDate(ahora, REGISTRO_CONFIG.ZONA_HORARIA, 'dd/MM/yyyy'),
    fechaISO: fechaISO,
    minutos: minutos,
    campus: '',
    programado: false,
    puedeContinuar: false,
    puedeEscanear: false,
    cerrarRegistro: false,
    inicioMinutos: null,
    limiteMinutos: null,
    cierreMinutos: null,
    horaInicio: '',
    horaLimite: '',
    horaCierre: '',
    mensaje: 'Selecciona un campus para consultar la jornada.'
  };

  if (!campus) return estado;

  const campusLimpio = validarCampus_(campus);
  estado.campus = campusLimpio;
  const jornada = buscarJornada_(fechaISO, campusLimpio);

  if (!jornada) {
    estado.cerrarRegistro = true;
    estado.mensaje = 'No hay una jornada de asistencia activa para este campus en esta fecha.';
    return estado;
  }

  estado.programado = true;
  estado.inicioMinutos = jornada.inicioMinutos;
  estado.limiteMinutos = jornada.limiteMinutos;
  estado.cierreMinutos = jornada.cierreMinutos;
  estado.horaInicio = jornada.horaInicio;
  estado.horaLimite = jornada.horaLimite;
  estado.horaCierre = jornada.horaCierre;
  estado.puedeContinuar = minutos >= jornada.inicioMinutos && minutos <= jornada.limiteMinutos;
  estado.puedeEscanear = minutos >= jornada.inicioMinutos && minutos < jornada.cierreMinutos;
  estado.cerrarRegistro = minutos >= jornada.cierreMinutos;
  estado.mensaje = estado.cerrarRegistro
    ? 'El horario de registro terminó.'
    : 'Jornada configurada.';
  return estado;
}

/** HOME -> REGISTRO. La fecha, campus y horario se validan en servidor. */
function iniciarRegistro(campus) {
  const campusLimpio = validarCampus_(campus);
  const estado = obtenerEstadoHorario_(campusLimpio);

  if (!estado.programado) {
    return { ok: false, codigo: 'SIN_JORNADA', mensaje: estado.mensaje, estado: estado };
  }
  if (!estado.puedeContinuar) {
    let mensaje;
    if (estado.minutos < estado.inicioMinutos) {
      mensaje = 'El registro todavía no está disponible. Inicia a las ' + estado.horaInicio + '.';
    } else {
      mensaje = 'No es posible tomar asistencias en este horario. El acceso cerró a las ' + estado.horaLimite + '.';
    }
    return { ok: false, codigo: 'FUERA_DE_HORARIO', mensaje: mensaje, estado: estado };
  }

  return {
    ok: true,
    campus: campusLimpio,
    hora: estado.horaTexto,
    estado: estado,
    mensaje: 'Registro habilitado.'
  };
}

/** Registra un QR válido. El servidor vuelve a validar la jornada y evita duplicados. */
function guardarAsistencia(qrLeido, campus) {
  const campusLimpio = validarCampus_(campus);
  const estado = obtenerEstadoHorario_(campusLimpio);

  if (!estado.programado) {
    return { ok: false, codigo: 'SIN_JORNADA', mensaje: estado.mensaje };
  }
  if (!estado.puedeEscanear) {
    return {
      ok: false,
      codigo: 'FUERA_DE_HORARIO',
      mensaje: estado.minutos < estado.inicioMinutos
        ? 'El registro todavía no ha comenzado.'
        : 'El registro de asistencias ya terminó.'
    };
  }

  const idRegistro = normalizarIdRegistro_(qrLeido);
  if (!idRegistro) {
    return { ok: false, codigo: 'QR_INVALIDO', mensaje: 'El código QR no contiene un número de registro válido.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.openById(obtenerSpreadsheetId_());
    const hojaMaster = ss.getSheetByName(REGISTRO_CONFIG.HOJA_MASTER);
    if (!hojaMaster) throw new Error('No se encontró la pestaña MASTER.');
    if (!masterContieneId_(hojaMaster, idRegistro)) {
      return { ok: false, codigo: 'NO_ENCONTRADO', mensaje: 'Este QR no está registrado en Hombría al Máximo.' };
    }

    const hoja = obtenerHojaRegistro_(ss);
    const ahora = new Date();
    const fecha = Utilities.formatDate(ahora, REGISTRO_CONFIG.ZONA_HORARIA, 'yyyy-MM-dd');
    const hora = Utilities.formatDate(ahora, REGISTRO_CONFIG.ZONA_HORARIA, 'hh:mm:ss a');

    const ultimaFila = hoja.getLastRow();
    if (ultimaFila >= 2) {
      const existentes = hoja.getRange(2, 1, ultimaFila - 1, 4).getDisplayValues();
      for (let i = 0; i < existentes.length; i++) {
        const idPrevio = String(existentes[i][0] || '').trim();
        const fechaPrevia = fechaCeldaAISO_(existentes[i][1]);
        if (idPrevio === idRegistro && fechaPrevia === fecha) {
          return {
            ok: true,
            duplicado: true,
            idRegistro: idRegistro,
            hora: String(existentes[i][2] || ''),
            campus: String(existentes[i][3] || ''),
            mensaje: 'Este voluntario ya fue registrado hoy.'
          };
        }
      }
    }

    hoja.appendRow([idRegistro, fecha, hora, campusLimpio]);
    return {
      ok: true,
      duplicado: false,
      idRegistro: idRegistro,
      hora: hora,
      campus: campusLimpio,
      mensaje: 'Asistencia registrada correctamente.'
    };
  } finally {
    lock.releaseLock();
  }
}

/** Genera un PDF con todas las asistencias del día actual y ambos campus. */
function descargarRegistrosDelDia() {
  const ss = SpreadsheetApp.openById(obtenerSpreadsheetId_());
  const hoja = obtenerHojaRegistro_(ss);
  const hoy = Utilities.formatDate(new Date(), REGISTRO_CONFIG.ZONA_HORARIA, 'yyyy-MM-dd');
  const hoyTexto = Utilities.formatDate(new Date(), REGISTRO_CONFIG.ZONA_HORARIA, 'dd/MM/yyyy');
  const ultimaFila = hoja.getLastRow();
  const filas = ultimaFila >= 2 ? hoja.getRange(2, 1, ultimaFila - 1, 4).getDisplayValues() : [];
  const registros = filas.filter(function (fila) { return fechaCeldaAISO_(fila[1]) === hoy; });

  if (!registros.length) {
    return { ok: false, sinRegistros: true, mensaje: 'Todavía no hay registros de asistencia para hoy.' };
  }

  let docId = null;
  try {
    const documento = DocumentApp.create('TEMP_Registro_Hombria_' + hoy);
    docId = documento.getId();
    const cuerpo = documento.getBody();
    cuerpo.clear();
    cuerpo.setMarginTop(36).setMarginBottom(36).setMarginLeft(36).setMarginRight(36);

    const titulo = cuerpo.appendParagraph('HOMBRÍA AL MÁXIMO');
    titulo.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    titulo.setFontFamily('Montserrat').setFontSize(18).setBold(true).setForegroundColor('#842626');

    const subtitulo = cuerpo.appendParagraph('REGISTRO DE ASISTENCIA');
    subtitulo.setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    subtitulo.setFontFamily('Montserrat').setFontSize(12).setBold(true).setForegroundColor('#28201F');

    const fechaParrafo = cuerpo.appendParagraph('Fecha: ' + hoyTexto + '    |    Total de registros: ' + registros.length);
    fechaParrafo.setFontFamily('Montserrat').setFontSize(9).setForegroundColor('#5D5553');
    fechaParrafo.setSpacingAfter(14);

    const tabla = cuerpo.appendTable([REGISTRO_CONFIG.ENCABEZADOS_REGISTRO].concat(registros));
    tabla.setBorderColor('#D8CECC').setBorderWidth(0.5);
    for (let c = 0; c < 4; c++) {
      const celda = tabla.getRow(0).getCell(c);
      celda.setBackgroundColor('#842626');
      celda.editAsText().setFontFamily('Montserrat').setFontSize(9).setBold(true).setForegroundColor('#FFFFFF');
    }
    for (let r = 1; r < tabla.getNumRows(); r++) {
      for (let c = 0; c < 4; c++) {
        const celda = tabla.getRow(r).getCell(c);
        if (r % 2 === 0) celda.setBackgroundColor('#F5F1F0');
        celda.editAsText().setFontFamily('Montserrat').setFontSize(8).setForegroundColor('#211B1A');
      }
    }

    documento.saveAndClose();
    const nombrePdf = 'Registro_Asistencia_' + hoy.replace(/-/g, '') + '.pdf';
    const pdf = DriveApp.getFileById(docId).getAs(MimeType.PDF).setName(nombrePdf);
    return {
      ok: true,
      nombre: nombrePdf,
      base64: Utilities.base64Encode(pdf.getBytes()),
      total: registros.length,
      fecha: hoyTexto
    };
  } finally {
    if (docId) {
      try { DriveApp.getFileById(docId).setTrashed(true); } catch (e) { console.error(e); }
    }
  }
}

// --------------------------- CONFIGURACIÓN PRIVADA ---------------------------

function obtenerHojaConfiguracion_(ss) {
  let hoja = ss.getSheetByName(REGISTRO_CONFIG.HOJA_CONFIGURACION);
  if (!hoja) {
    hoja = ss.insertSheet(REGISTRO_CONFIG.HOJA_CONFIGURACION);
    hoja.getRange(1, 1, 1, REGISTRO_CONFIG.ENCABEZADOS_CONFIG.length)
      .setValues([REGISTRO_CONFIG.ENCABEZADOS_CONFIG]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, 6)
      .setFontWeight('bold').setBackground('#842626').setFontColor('#FFFFFF');
    hoja.setColumnWidth(1, 75);
    hoja.setColumnWidth(2, 115);
    hoja.setColumnWidth(3, 135);
    hoja.setColumnWidths(4, 3, 155);
    configurarFormatoHojaHorarios_(hoja, true);
    protegerConfiguracionSoloPropietario_(hoja);
  } else {
    const headers = hoja.getRange(1, 1, 1, 6).getDisplayValues()[0].map(v => String(v).trim());
    if (headers.join('|') !== REGISTRO_CONFIG.ENCABEZADOS_CONFIG.join('|')) {
      throw new Error('Los encabezados de Configuracion_Registro deben ser: ' + REGISTRO_CONFIG.ENCABEZADOS_CONFIG.join(', '));
    }
    if (hoja.getProtections(SpreadsheetApp.ProtectionType.SHEET).length === 0) {
      protegerConfiguracionSoloPropietario_(hoja);
    }
  }
  return hoja;
}

function configurarFormatoHojaHorarios_(hoja, insertarCasillas) {
  if (insertarCasillas) hoja.getRange('A2:A500').insertCheckboxes();
  hoja.getRange('B2:B500').setNumberFormat('dd/mm/yyyy');
  hoja.getRange('D2:F500').setNumberFormat('hh:mm');
  const reglaCampus = SpreadsheetApp.newDataValidation()
    .requireValueInList(REGISTRO_CONFIG.CAMPUS_VALIDOS, true)
    .setAllowInvalid(false)
    .build();
  hoja.getRange('C2:C500').setDataValidation(reglaCampus);
  hoja.getRange('A1:F1').setNote('Una fila por reunión y campus. Activa solo las jornadas que deban aceptar asistencia.');
}

/** Protege toda la pestaña y deja como editor únicamente al usuario efectivo/propietario. */
function protegerConfiguracionSoloPropietario_(hoja) {
  let protecciones = hoja.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  let proteccion = protecciones.length ? protecciones[0] : hoja.protect();
  proteccion.setDescription('Configuración de horarios de Hombría — edición exclusiva del propietario');
  proteccion.setWarningOnly(false);

  const correoPropietario = Session.getEffectiveUser().getEmail();
  if (correoPropietario) {
    const editores = proteccion.getEditors();
    editores.forEach(function (editor) {
      if (editor.getEmail() !== correoPropietario) proteccion.removeEditor(editor);
    });
    if (proteccion.canDomainEdit()) proteccion.setDomainEdit(false);
  } else {
    console.warn('No se pudo determinar el correo efectivo. Revisa manualmente la protección de Configuracion_Registro.');
  }
}

/** Busca exactamente una jornada activa que coincida con fecha y campus. */
function buscarJornada_(fechaISO, campus) {
  const ss = SpreadsheetApp.openById(obtenerSpreadsheetId_());
  const hoja = obtenerHojaConfiguracion_(ss);
  const ultimaFila = hoja.getLastRow();
  if (ultimaFila < 2) return null;

  const rango = hoja.getRange(2, 1, ultimaFila - 1, 6);
  const valores = rango.getValues();
  const visibles = rango.getDisplayValues();
  const coincidencias = [];

  for (let i = 0; i < valores.length; i++) {
    const fila = valores[i];
    const display = visibles[i];
    const activo = esActivo_(fila[0]);
    const fechaFila = fechaValorAISO_(fila[1], display[1]);
    const campusFila = String(fila[2] || display[2] || '').trim();
    if (!activo || fechaFila !== fechaISO || campusFila !== campus) continue;

    const inicio = horaCeldaAMinutos_(fila[3], display[3]);
    const limite = horaCeldaAMinutos_(fila[4], display[4]);
    const cierre = horaCeldaAMinutos_(fila[5], display[5]);
    if (inicio === null || limite === null || cierre === null || !(inicio < limite && limite <= cierre)) {
      throw new Error('Revisa las horas de la fila ' + (i + 2) + ' en Configuracion_Registro. Usa HH:mm y verifica que Inicio < Límite <= Cierre.');
    }
    coincidencias.push({
      fila: i + 2,
      inicioMinutos: inicio,
      limiteMinutos: limite,
      cierreMinutos: cierre,
      horaInicio: minutosAHora_(inicio),
      horaLimite: minutosAHora_(limite),
      horaCierre: minutosAHora_(cierre)
    });
  }

  if (coincidencias.length > 1) {
    throw new Error('Hay más de una jornada activa para ' + campus + ' el ' + fechaISO + '. Deja una sola fila activa para esa fecha y campus.');
  }
  return coincidencias.length ? coincidencias[0] : null;
}

function esActivo_(valor) {
  if (valor === true) return true;
  const texto = String(valor == null ? '' : valor).trim().toUpperCase();
  return ['TRUE', 'VERDADERO', 'SI', 'SÍ', 'ACTIVO', '1'].indexOf(texto) !== -1;
}

function fechaValorAISO_(valor, display) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, REGISTRO_CONFIG.ZONA_HORARIA, 'yyyy-MM-dd');
  }
  return fechaCeldaAISO_(display || valor);
}

function horaCeldaAMinutos_(valor, display) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Number(Utilities.formatDate(valor, REGISTRO_CONFIG.ZONA_HORARIA, 'H')) * 60 +
      Number(Utilities.formatDate(valor, REGISTRO_CONFIG.ZONA_HORARIA, 'm'));
  }
  if (typeof valor === 'number' && isFinite(valor) && valor >= 0 && valor < 1) {
    return Math.round(valor * 24 * 60) % (24 * 60);
  }
  let texto = String(display || valor || '').trim().toUpperCase();
  if (!texto) return null;
  texto = texto.replace(/\./g, '').replace(/\s+/g, '');
  const match = texto.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(AM|PM|A\.M\.|P\.M\.)?$/);
  if (!match) return null;
  let hora = Number(match[1]);
  const minuto = Number(match[2]);
  const meridiano = match[3] || '';
  if (minuto > 59 || hora > 23) return null;
  if (meridiano === 'PM' && hora < 12) hora += 12;
  if (meridiano === 'AM' && hora === 12) hora = 0;
  if (hora > 23) return null;
  return hora * 60 + minuto;
}

function minutosAHora_(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2);
}

// --------------------------- HOJAS Y VALIDACIÓN ---------------------------

function validarCampus_(campus) {
  const valor = String(campus || '').trim();
  if (REGISTRO_CONFIG.CAMPUS_VALIDOS.indexOf(valor) === -1) {
    throw new Error('Selecciona un campus válido: Puebla o Huejotzingo.');
  }
  return valor;
}

function obtenerHojaRegistro_(ss) {
  let hoja = ss.getSheetByName(REGISTRO_CONFIG.HOJA_REGISTRO);
  if (!hoja) hoja = ss.insertSheet(REGISTRO_CONFIG.HOJA_REGISTRO);
  const encabezados = hoja.getRange(1, 1, 1, 4).getDisplayValues()[0].map(v => String(v).trim());
  if (encabezados.every(v => !v)) {
    hoja.getRange(1, 1, 1, 4).setValues([REGISTRO_CONFIG.ENCABEZADOS_REGISTRO]);
    hoja.setFrozenRows(1);
    hoja.getRange(1, 1, 1, 4).setFontWeight('bold').setBackground('#842626').setFontColor('#FFFFFF');
  } else {
    for (let i = 0; i < 4; i++) {
      if (encabezados[i] !== REGISTRO_CONFIG.ENCABEZADOS_REGISTRO[i]) {
        throw new Error('Los encabezados de Registro_Asistencia deben ser: ID_Registro, Fecha, Hora, Campus.');
      }
    }
  }
  return hoja;
}

function masterContieneId_(hojaMaster, idRegistro) {
  const ultimaFila = hojaMaster.getLastRow();
  if (ultimaFila < 2) return false;
  const ids = hojaMaster.getRange(2, REGISTRO_CONFIG.COLUMNA_ID_MASTER, ultimaFila - 1, 1).getDisplayValues();
  return ids.some(function (fila) { return String(fila[0] || '').trim() === idRegistro; });
}

function normalizarIdRegistro_(valor) {
  const texto = String(valor == null ? '' : valor).trim();
  if (/^\d{1,12}$/.test(texto)) return texto;
  const coincidencia = texto.match(/^\s*#?\s*(\d{1,12})\s*$/);
  return coincidencia ? coincidencia[1] : '';
}

function fechaCeldaAISO_(valor) {
  const texto = String(valor || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const m = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return texto;
}
