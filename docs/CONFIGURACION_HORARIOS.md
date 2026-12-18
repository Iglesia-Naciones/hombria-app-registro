# Configuración de jornadas de asistencia

La pestaña `Configuracion_Registro` se administra directamente desde el documento de Google Sheets. Se crea y se protege ejecutando `prepararConfiguracionRegistro()` desde Apps Script con la cuenta propietaria.

Cada reunión necesita una fila:

| Activo | Fecha | Campus | Hora_Inicio | Hora_Limite_Continuar | Hora_Cierre |
|---|---|---|---|---|---|
| TRUE | 03/02/2027 | Puebla | 18:30 | 19:35 | 19:40 |
| TRUE | 04/02/2027 | Huejotzingo | 18:30 | 19:35 | 19:40 |

Los renglones son ejemplos de estructura; sustituirlos/agregar las fechas reales de cada reunión.

- `Activo`: casilla marcada para habilitar esa jornada; desmarcarla para cancelarla.
- `Fecha`: fecha local de la reunión, día/mes/año.
- `Campus`: `Puebla` o `Huejotzingo`.
- `Hora_Inicio`: desde cuándo puede entrar el equipo.
- `Hora_Limite_Continuar`: última hora para iniciar una nueva sesión.
- `Hora_Cierre`: hora exacta a la que la app cierra la cámara y el servidor deja de aceptar registros.

La misma combinación de fecha y campus no debe tener más de una fila activa. Si no hay fila activa para la fecha y campus seleccionados, el acceso se rechaza.

El sistema usa `America/Mexico_City`. Las validaciones se realizan en Apps Script y no confían en la hora del teléfono.
