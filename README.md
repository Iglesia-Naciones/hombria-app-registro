# Hombría al Máximo — App de Registro

Este repositorio contiene el código fuente y los recursos gráficos de la App de Registro.

## Qué guarda cada servicio

- **GitHub público:** código de la aplicación y recursos visuales de Hombría. No guardar aquí registros de voluntarios, datos personales, contraseñas ni tokens.
- **Google Apps Script:** ejecuta la aplicación y procesa los escaneos.
- **Google Sheets:** conserva `MASTER`, `Registro_Asistencia` y `Configuracion_Registro`.

GitHub no es la base de datos de las asistencias. Cada escaneo se deposita en la pestaña `Registro_Asistencia` del documento institucional, no en este repositorio público.

## Archivos

- `src/Code.gs`: servidor, validación de horarios y registro de QR.
- `src/Index.html`: interfaz móvil HOME, menú y REGISTRO.
- `src/BrandAssets.gs`: recursos originales embebidos para Apps Script.
- `src/appsscript.json`: configuración de Apps Script.
- `assets/`: archivos originales de marca e íconos.

## Configuración privada necesaria en Apps Script

El ID del Google Sheets no está incluido en este repositorio público. Después de copiar los archivos a un proyecto independiente de Apps Script:

1. Abre **Configuración del proyecto**.
2. En **Propiedades de la secuencia de comandos**, agrega la propiedad:
   - Nombre: `SPREADSHEET_ID`
   - Valor: el ID del documento institucional `Hombría al Máximo - Asistencias`.
3. Guarda los cambios.
4. Ejecuta `prepararConfiguracionRegistro()` una sola vez y autoriza los permisos.
5. Agrega las jornadas a `Configuracion_Registro`, una fila por fecha y campus.
6. Implementa como **Aplicación web**, ejecutando como el propietario/administrador autorizado.

## Columnas de `Configuracion_Registro`

`Activo | Fecha | Campus | Hora_Inicio | Hora_Limite_Continuar | Hora_Cierre`

Campus admitidos: `Puebla` y `Huejotzingo`. Zona horaria: `America/Mexico_City`.

## Seguridad

Este repositorio es público: cualquiera puede leer y copiar el código y los recursos incluidos. Nunca agregues datos de voluntarios, exportaciones de Google Sheets, IDs de acceso sensibles, contraseñas, tokens OAuth ni archivos `.clasprc.json`. Los registros permanecen en el Google Sheets institucional con acceso restringido.
