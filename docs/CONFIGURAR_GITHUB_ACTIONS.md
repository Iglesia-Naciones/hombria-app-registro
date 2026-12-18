# Conectar el repositorio privado con Apps Script

Este proyecto usa clasp en GitHub Actions. No requiere Node.js instalado en la computadora local.

1. Crear un proyecto Apps Script independiente y habilitar Apps Script API desde la configuración de usuario de Apps Script.
2. Abrir un GitHub Codespace sobre el repositorio. El Codespace es un entorno remoto con Node.js.
3. En su terminal ejecutar `npm install --global @google/clasp` y `clasp login --no-localhost` para autenticar la cuenta de Google que posee/ejecuta el documento. Completar el consentimiento de Google en el navegador.
4. Codificar el archivo de autenticación de clasp en Base64 dentro del Codespace y copiarlo directamente a un secret de GitHub. No imprimirlo en logs ni pegarlo en el chat. En Linux: `base64 -w 0 ~/.clasprc.json`.
5. En Settings > Secrets and variables > Actions del repositorio crear `CLASPRC_JSON_BASE64` con ese valor y `SCRIPT_ID` con el ID del proyecto Apps Script.
6. Hacer un commit de prueba en `src/`. Revisar la ejecución en Actions. El workflow ejecuta `clasp push --force` desde el runner de GitHub.
7. Después de sincronizar, abrir Apps Script y actualizar la implementación web existente para que el usuario final reciba el código publicado más reciente.

No guardar `.clasprc.json`, tokens, cookies ni contraseñas dentro del repositorio. Mantener el repositorio privado y las credenciales únicamente en GitHub Secrets.
