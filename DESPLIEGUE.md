# Despliegue en Homelab

Arranca primero Homelab para crear la red homelab_drive. Desde este repositorio actualizado, crea si faltan `library` y `annotations`. Comprueba que UID/GID 1000 tienen los permisos requeridos en ambos directorios. Conserva una copia independiente y restaurable antes de cualquier cambio de permisos. Ejecuta `docker compose config --quiet` y `docker compose up -d --build`.

Abre Drive-PDF desde el portal. Prueba listado, búsqueda, subida de un PDF, apertura y guardado de anotaciones. Los contenedores actuales usan Node.js. La migración a Rust y el confinamiento completo de aperturas siguen pendientes.
