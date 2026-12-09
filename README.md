# Mi Drive

Biblioteca local de PDFs con carpetas, buscador, visor y subrayados. Los originales se guardan en `library/` y las anotaciones en `annotations/`. El visor y sus librerías se sirven desde la propia aplicación.

## Despliegue en Homelab

1. Ejecuta `sh networks.sh` desde [Homelab](https://github.com/Eduu64/Homelab).
2. Desde Drive-PDF, ejecuta `docker compose up -d --build` y revisa `docker compose ps`.
3. Ejecuta `sh install.sh` desde Homelab y abre `http://IP_LAN_DEL_SERVIDOR:8090/`.

El Compose actual conecta `mi-drive` a la red interna `homelab_drive`. Nginx de Homelab publica el puerto 8090 y aplica la lista de acceso de la LAN antes de llegar al backend. El servicio no necesita un proxy de salida. El límite de cada subida se controla con `MAX_MB` en el Compose.

## Acceso a los documentos

Los clientes admitidos por Nginx (LAN y login de Homelab) pueden leer la biblioteca. Para escribir (subir, mover, borrar, gestionar la cuarentena) hace falta `NASPDF_TOKEN`: sin él la API queda en modo lectura. Pásalo por un `.env` privado (ya está en `.gitignore`); la web lo pide una vez y lo recuerda en ese navegador. La lectura sigue accesible a los clientes que llegan a la app. Para documentos privados en una red compartida, protege el acceso con autenticación y HTTPS.

## Análisis de subidas y cuarentena

Cada PDF que entra en el drive se analiza antes de aparecer en la biblioteca. El análisis es propio, sin dependencias y en streaming: en las pruebas el contenedor se quedó en unos 30 MB de RAM subiendo un PDF de 300 MB. No hay antivirus residente, porque ClamAV necesita más de 1 GB de RAM.

- **Peligro → cuarentena:** JavaScript (también ofuscado con `#xx` o escondido en object streams comprimidos), `/Launch`, archivos que no son PDF y la firma de prueba EICAR.
- **Aviso → se acepta y se marca:** archivos incrustados, XFA, RichMedia, envío de formularios, acciones automáticas y PDF cifrados (análisis parcial). Con `PDF_SCAN=estricto` también van a cuarentena.
- **Lo copiado a mano en `library/`** se revisa 30 s después de arrancar y cada `SCAN_INTERVAL_H` horas (12 por defecto). Solo se analizan archivos nuevos o cambiados.

Los archivos bloqueados se guardan en `quarantine/` con permisos 600. Están fuera de la biblioteca y de las copias de seguridad, y nunca se sirven. La interfaz avisa en tiempo real y muestra el botón **Cuarentena**, desde el que puedes eliminarlos o restaurarlos (las dos acciones piden la clave de escritura). Un archivo restaurado queda marcado como «Permitido» y no se vuelve a mover mientras no cambie. `estado/cuarentena.json` guarda un resumen pequeño para el Monitor de Homelab.

Si algún día tienes un `clamd` con RAM de sobra (por ejemplo, en otra máquina), define `CLAMD_SOCKET` o `CLAMD_HOST`/`CLAMD_PORT` y se usará además del análisis propio. Con `CLAMD_REQUIRED=1`, si clamd no responde la subida se rechaza.

## Copias y migración

Haz una copia de ambas carpetas y verifica que puedes recuperar los originales y sus anotaciones. Si vas a trasladar la biblioteca, detén la app antes de copiar para evitar cambios durante la copia. Para importar una biblioteca anterior de Directus, PostgreSQL y MinIO, sigue la [guía de migración](migrate/README.md).

Desde una red autorizada, comprueba que puedes abrir un PDF y recuperar sus anotaciones. Desde la red de invitados, comprueba que Nginx o el router impiden el acceso.
