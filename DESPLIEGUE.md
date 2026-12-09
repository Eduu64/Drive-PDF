# Despliegue en Homelab

Arranca primero Homelab para crear la red homelab_drive. Desde este repositorio actualizado, crea si faltan los directorios de datos y dáselos al usuario 1000: `mkdir -p library annotations quarantine estado && sudo chown 1000:1000 library annotations quarantine estado && chmod 700 quarantine`. Si Docker los crea por ti, serán de root y las escrituras fallarán. Conserva una copia independiente y restaurable antes de cualquier cambio de permisos. Ejecuta `docker compose config --quiet` y `docker compose up -d --build`.

Abre Drive-PDF desde el portal. Prueba listado, búsqueda, subida de un PDF, apertura y guardado de anotaciones. Los contenedores actuales usan Node.js. La migración a Rust y el confinamiento completo de aperturas siguen pendientes.

La descarga PDF verifica el confinamiento en la biblioteca y conserva el soporte de peticiones Range. En Linux comprueba también la ubicación del descriptor abierto. El guardado y borrado de anotaciones comprueban su directorio. En Linux lo abren mediante descriptores y rechazan enlaces simbólicos en los directorios. Prueba guardar, reabrir y borrar una anotación después de actualizar. Las demás operaciones de escritura conservan su implementación anterior.

## Copia y restauración de prueba

Desde Drive-PDF, ejecuta `./backup.sh /ruta/de/copias` en el servidor Linux. Usa un disco o destino al que el contenedor carezca de acceso. El script detiene temporalmente el servicio si estaba en ejecución, copia biblioteca y anotaciones juntas y lo vuelve a arrancar. Comprueba el archivo con gzip y genera SHA256SUMS. Guarda otra copia fuera del host.

Para ensayar la restauración, desde el directorio de una copia de confianza ejecuta `sha256sum -c SHA256SUMS`. Extrae con `tar -xzf drive-pdf.tar.gz -C /ruta/vacia/de/prueba`, y comprueba un PDF y su anotación antes de plantear un cambio en el volumen activo. Las copias no se eliminan automáticamente.

Las subidas y movimientos verifican los directorios de destino y conservan la protección ante colisiones. Mantén library y annotations en volúmenes separados, cada uno en un solo sistema de archivos. Después de actualizar, prueba una subida, un cambio de nombre con anotaciones y un movimiento a otra carpeta desde el visor.

Las operaciones de carpeta y la lectura de anotaciones también pasan por directorios confinados. El servidor limita la lectura a capas del tamaño admitido por el editor. Tras actualizar, comprueba creación y borrado de carpetas vacías y reapertura de anotaciones existentes.

## Lector PDF opcional en Rust

Para pruebas, ejecuta `docker compose -f docker-compose.yml -f compose.rust-pdf.yml up -d --build`. El proceso Rust corre sin red, recibe solo lecturas de PDF por socket Unix y tiene la biblioteca montada en solo lectura. El visor, el control de acceso, las escrituras y las anotaciones siguen pasando por el backend actual. Prueba abrir un documento grande, el cambio de página y las anotaciones. Para volver al modo anterior, levanta el Compose base y detén luego el lector opcional. Conserva los volúmenes de datos.

## Clave de escritura

Configura NASPDF_TOKEN con una clave aleatoria en el .env privado antes de actualizar y reconstruir. Con una clave vacía la API queda en modo lectura. Usa HTTPS en la LAN o el túnel de Tailscale. 

## Aislamiento del contenedor

La imagen ya no arranca como root: el código pertenece a root y el proceso corre como `node` (1000), con sistema de archivos de solo lectura, sin capacidades, `no-new-privileges`, `/tmp` con `noexec` y una red interna sin salida a Internet. Límites: 96 MB de RAM sin swap, 32 procesos y un heap de V8 de 64 MB. Las páginas llevan una CSP estricta (solo código propio) y los PDF se sirven con `Content-Security-Policy: sandbox`, así que, aunque alguien abra uno directamente, el navegador no ejecuta sus scripts.

Tras actualizar, sube un PDF normal y comprueba que se abre. Para probar la cuarentena sin riesgo, sube un PDF que contenga el texto `EICAR-STANDARD-ANTIVIRUS-TEST-FILE` y comprueba que aparece el aviso.
