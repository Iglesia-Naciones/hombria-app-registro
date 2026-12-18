# Hombría al Máximo — App de Registro

Aplicación móvil de registro de asistencia. La interfaz y el backend se publican en Google Apps Script; Google Sheets conserva los voluntarios, asistencias y horarios. GitHub almacena el código fuente y su historial de cambios.

## Arquitectura

- **GitHub privado:** código, historial y control de versiones.
- **GitHub Actions + clasp:** sincroniza los archivos de `src/` con un proyecto independiente de Google Apps Script. La compilación/publicación corre en GitHub; no requiere instalar Node.js en la computadora de la iglesia.
- **Google Apps Script:** entrega la app, escanea/valida los QR y escribe los registros como la cuenta que implementó la aplicación.
- **Google Sheets:** usa el archivo existente `Hombría al Máximo - Asistencias`.

## Recursos gráficos oficiales

Los tres recursos compartidos por el usuario están en `assets/`:

- `fondo-hombria.webp`: fondo vertical de la app.
- `logo-hombria-blanco.webp`: logotipo horizontal blanco.
- `icono-app-hombria.webp`: ícono de la app.

`src/BrandAssets.gs` contiene los mismos recursos codificados como data URI para que Apps Script los sirva sin necesitar enlaces públicos a archivos privados.

## Google Sheets

Documento configurado: `1rfdR6xmw_YMeaAQ5F9xET3m-jlSsCLBXtWYZPdTZKy0`.

- `MASTER`: valida el número QR en la columna I.
- `Registro_Asistencia`: recibe exactamente `ID_Registro`, `Fecha`, `Hora`, `Campus`.
- `Configuracion_Registro`: cada fila representa una jornada de un campus. La pestaña se protege para que solo el propietario/usuario efectivo pueda editarla. Para que literalmente solo tú puedas editarla, la misma cuenta debe ser propietaria del documento y desplegar la app como “Yo”; el propietario de un archivo de Google conserva siempre sus permisos.

### Columnas de `Configuracion_Registro`

| Columna | Campo | Ejemplo |
|---|---|---|
| A | Activo | casilla marcada |
| B | Fecha | 03/02/2027 |
| C | Campus | Puebla |
| D | Hora_Inicio | 18:30 |
| E | Hora_Limite_Continuar | 19:35 |
| F | Hora_Cierre | 19:40 |

Usar `Puebla` o `Huejotzingo` exactamente. Las fechas se interpretan como día/mes/año y la zona horaria es `America/Mexico_City`. Una jornada solo queda habilitada cuando la fila está activa y coincide con la fecha y campus elegidos. Si no hay coincidencia activa, la app bloquea el acceso.

**Regla de operación:** Inicio <= ahora <= Límite permite pulsar CONTINUAR. Una sesión ya iniciada puede escanear hasta antes de Hora_Cierre. Al llegar a Hora_Cierre, la interfaz vuelve a HOME y el servidor rechaza nuevos escaneos.

`prepararConfiguracionRegistro()` crea la pestaña si hace falta y configura la protección. Ejecutarla una vez desde el editor de Apps Script usando la cuenta propietaria del documento. Después, editar directamente la pestaña protegida desde Sheets.

## Instalar en Apps Script

1. Iniciar sesión en la cuenta institucional propietaria/ejecutora del documento de Google Sheets.
2. Crear un proyecto **independiente** en <https://script.google.com/>. No sustituir el proyecto de inscripciones ni el sistema original de asistencias.
3. Crear los archivos `Code.gs`, `BrandAssets.gs` e `Index.html` copiando los equivalentes de `src/`.
4. Habilitar el manifiesto `appsscript.json` en Configuración del proyecto y copiar el contenido de `src/appsscript.json`.
5. Guardar y ejecutar `prepararConfiguracionRegistro()` una sola vez. Autorizar los permisos y comprobar en Sheets que se creó `Configuracion_Registro` y que solo el propietario puede editarla.
6. Agregar las filas de reuniones necesarias, una por fecha y campus, y marcar Activo.
7. Implementar > Nueva implementación > Aplicación web. Ejecutar como **Yo** (la cuenta propietaria/ejecutora). Restringir el acceso al personal autorizado.
8. Probar desde un teléfono real, permitiendo cámara y verificando una fila en `Registro_Asistencia`.

## GitHub + despliegue automatizado

1. Crear en GitHub un repositorio llamado `hombria-app-registro` y marcarlo **Private**.
2. Subir el contenido de este paquete a la rama `main`.
3. Crear el proyecto independiente de Apps Script siguiendo los pasos anteriores y copiar su Script ID desde Configuración del proyecto.
4. En GitHub, entrar a Settings > Secrets and variables > Actions y crear:
   - `SCRIPT_ID`: Script ID del proyecto independiente de Apps Script.
   - `CLASPRC_JSON_BASE64`: archivo de credenciales de `clasp` codificado en Base64. Nunca guardar este dato en archivos del repositorio ni compartirlo por chat.
5. La autenticación de `clasp` puede prepararse en un GitHub Codespace (Node corre en el entorno remoto; no hace falta instalarlo en el equipo local). Habilitar también Google Apps Script API en la configuración de usuario de Apps Script.
6. Al hacer push de cambios en `src/` a `main`, GitHub Actions ejecutará `clasp push --force` con los secretos y sincronizará el código con Apps Script.
7. La primera implementación web se realiza desde Apps Script. Después de sincronizar cambios, actualiza la implementación existente desde Apps Script para que la URL publicada use la nueva versión.

## Seguridad

- No subir tokens de Google, `.clasprc.json`, contraseñas ni secretos al repositorio.
- Mantener el repositorio privado.
- La hoja `Configuracion_Registro` debe conservar la protección de propietario.
- Publicar la app ejecutando como la cuenta propietaria/ejecutora del Sheet y limitar quién puede abrir la URL.
- El servidor vuelve a validar jornada, campus, voluntario y duplicados; el reloj del teléfono no autoriza asistencias.

## Archivos de la app

- `src/Code.gs`: backend y conexión a Sheets.
- `src/Index.html`: HOME, menú lateral y pantalla de escaneo.
- `src/BrandAssets.gs`: fondo, logotipo e ícono oficiales en data URI.
- `src/appsscript.json`: manifiesto de Apps Script.
