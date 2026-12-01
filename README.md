# Mi Drive

Biblioteca local de PDFs con carpetas, buscador, visor y subrayados. Los originales se guardan en `library/` y las anotaciones en `annotations/`. El visor y sus librerías se sirven desde la propia aplicación.

## Despliegue en Homelab

1. Ejecuta `sh networks.sh` desde [Homelab](https://github.com/Eduu64/Homelab).
2. Desde Drive-PDF, ejecuta `docker compose up -d --build` y revisa `docker compose ps`.
3. Ejecuta `sh install.sh` desde Homelab y abre `http://IP_LAN_DEL_SERVIDOR:8090/`.

El Compose actual conecta `mi-drive` a la red interna `homelab_drive`. Nginx de Homelab publica el puerto 8090 y aplica la lista de acceso de la LAN antes de llegar al backend. El servicio no necesita un proxy de salida. El límite de cada subida se controla con `MAX_MB` en el Compose.

## Acceso a los documentos

El despliegue actual confía en la LAN. Los clientes admitidos por Nginx pueden leer la biblioteca y, por defecto, modificarla. El servidor admite `NASPDF_TOKEN` como control opcional para escrituras. Para usarlo, pásalo al entorno del contenedor mediante Compose y guarda el valor fuera de Git. La lectura sigue accesible a los clientes que llegan a la app. Para documentos privados en una red compartida, protege el acceso con autenticación y HTTPS.

## Copias y migración

Haz una copia de ambas carpetas y verifica que puedes recuperar los originales y sus anotaciones. Si vas a trasladar la biblioteca, detén la app antes de copiar para evitar cambios durante la copia. Para importar una biblioteca anterior de Directus, PostgreSQL y MinIO, sigue la [guía de migración](migrate/README.md).

Desde una red autorizada, comprueba que puedes abrir un PDF y recuperar sus anotaciones. Desde la red de invitados, comprueba que Nginx o el router impiden el acceso.
