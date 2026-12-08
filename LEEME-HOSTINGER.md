# En equipo — versión para Hostinger

Este paquete está adaptado a Node.js 24 + Next.js + MySQL/MariaDB. Conserva el calendario responsive, los PIN, la rotación barajada por semanas (aseo general lunes/miércoles/viernes y baño martes/jueves), notas, insumos y exportación de calendario.

## Antes de empezar

Necesitas alojamiento con soporte para aplicaciones Node.js y una base MySQL/MariaDB. No es un sitio PHP ni basta con descomprimirlo dentro de public_html. Esta copia no modifica tu sitio de ChatGPT.

El ZIP incluye el código, no los registros actuales de Sites: debes configurar de nuevo los PIN y generar los turnos. No contiene contraseñas reales, sesiones ni datos privados. Si necesitas conservar los registros de la versión anterior, realiza una migración aparte antes de sustituirla.

## Instalación

1. Crea una base de datos MySQL/MariaDB y su usuario en Hostinger. Importa `schema.sql` en esa base vacía usando phpMyAdmin. No lo importes sobre tablas existentes.
2. Crea una aplicación Node.js y sube este ZIP desde la sección de aplicaciones, si tu plan ofrece carga de archivos; también puedes importar el código desde un repositorio Git. La raíz del proyecto es la carpeta que contiene `package.json`.
3. Selecciona Node.js 24. Instalación: `npm ci`. Compilación: `npm run build`. Inicio: `npm start`. El servidor usa el puerto `PORT` proporcionado por el alojamiento; no lo fijes manualmente si Hostinger lo gestiona.
4. Configura las variables de `.env.example` en el panel de la aplicación. Si esta aplicación Node.js y MySQL están en el mismo alojamiento Hostinger, usa DB_HOST=127.0.0.1 (no localhost ni el host remoto mostrado en la tarjeta de conexión). Usa el usuario, contraseña y nombre exactos de tu base de datos. El host srv####.hstgr.io solo corresponde a conexiones externas autorizadas. Para una base remota que requiera TLS, configura `DB_SSL=true` y conserva la verificación de certificado.
5. Genera `ADMIN_SETUP_KEY` con una clave aleatoria privada de al menos 24 caracteres. Puedes generar una de 64 caracteres ejecutando `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Guárdala en un administrador de contraseñas. No la compartas con los compañeros: permite activar la oficina y recuperar el PIN de Joel.
6. Despliega y activa HTTPS antes de usar el acceso por PIN: las cookies de sesión son Secure.
7. Abre el dominio, pulsa Configurar oficina e introduce ADMIN_SETUP_KEY y un PIN nuevo de seis dígitos para Joel. Después asigna los PIN desde Equipo y comparte la dirección con tus compañeros.

## Variables

- DB_HOST (127.0.0.1 para la aplicación Node.js en el mismo hosting), DB_PORT (3306 por defecto), DB_USER, DB_PASSWORD, DB_NAME: conexión MySQL/MariaDB.
- DB_SSL: true solo si la conexión de tu proveedor requiere TLS con certificado válido.
- ADMIN_SETUP_KEY: clave privada de instalación y recuperación; mínimo 24 caracteres.

## Uso y mantenimiento

- En esta versión los compañeros entran directamente por PIN; no necesitan ChatGPT. La página inicial muestra los nombres del equipo, pero calendario, notas e insumos guardados requieren PIN.
- Las notas pueden quedar sin fecha en el tablero o llevar una fecha para aparecer con su sticker en el calendario. Abre un día para agregar una nota o edita una nota existente para asignarle fecha. Las notas fechadas se incluyen al exportar todo el mes; cada nota también se puede guardar como evento de día completo en Google o Apple Calendar.
- En Puntuaciones, cada persona puede dar un like o dislike a un turno ya completado de otro compañero y dejarle un comentario. La persona evaluada ve sus comentarios privados; los demás solo ven totales. Cada evaluador tiene un voto por turno y puede cambiarlo.
- El ranking muestra una semana a la vez, de lunes a domingo, con 1 punto por like y −1 por dislike sobre turnos completados. Puedes ver semanas anteriores o siguientes. En cada perfil aparecen únicamente comentarios positivos que quien los escribió autorizó compartir y que la persona evaluada decidió publicar. Otros compañeros pueden dar un corazón a cada comentario público una sola vez. Los comentarios antiguos permanecen privados hasta que su autor edite la evaluación y permita compartirla.
- Todos pueden solicitar insumos. Solo Joel edita, marca como comprado o elimina solicitudes ya publicadas. Quien paga una compra puede subir una imagen del ticket y su importe; solo esa persona y Joel pueden abrirla. Joel marca después el reembolso como pagado. La app guarda imágenes JPG, PNG y WebP de hasta 4 MB tras compresión.
- La tabla `receipts` se crea automáticamente la primera vez que se usa la aplicación actualizada; el usuario MySQL necesita permiso para crear tablas. Para una instalación nueva ya se incluye en `schema.sql`. No vuelvas a importar `schema.sql` en una base existente.
- Calendario → Organizar rotación permite rebarajar pendientes, conservando completados y fechas pasadas.
- Al agregar una persona, la casilla para incluirla en la rotación inicia desmarcada. Puede entrar con PIN y usar el sitio sin recibir turnos. Joel la puede incluir o pausar después desde Equipo. Los cambios afectan los siguientes sorteos; rebaraja pendientes para modificar turnos futuros ya existentes.
- Google abre un formulario de evento para confirmar Guardar. Apple descarga un archivo .ics para importar. Las copias exportadas no se sincronizan automáticamente.
- Haz copias de seguridad periódicas de la base de datos. No elimines tablas al actualizar el código. Reutiliza las variables configuradas.
- Si se olvida el PIN de Joel, usa la recuperación e introduce ADMIN_SETUP_KEY. Si se pierde esta clave, cambia su variable desde el panel de Hostinger y reinicia la aplicación.
- No publiques `.env` ni contraseñas en un repositorio o en public_html.

## Diagnóstico

- Error al cargar la oficina: revisa las variables MySQL y la importación de schema.sql.
- «Origen no válido» al activar la oficina: sube esta versión actualizada; la validación acepta el dominio público enviado por Hostinger aunque Next.js reciba una URL interna del proxy. Abre el sitio desde su propio dominio HTTPS, sin incrustarlo en otra página.
- Sesión que no persiste: confirma que navegas por HTTPS y que usas siempre el mismo dominio.
- No existe la opción Node.js en tu panel: comprueba si tu plan la incluye; este ZIP no funciona como un paquete PHP.
- Descarga bloqueada en el navegador interno de ChatGPT: abre el dominio en Safari o Chrome e inicia sesión allí.

La adaptación se entrega para que la despliegues. No se ha conectado a tu base de datos real ni desplegado en tu cuenta Hostinger.

## Validación de esta entrega

Compilación de producción y comprobación TypeScript aprobadas. La conexión y las operaciones MySQL no se han probado contra una base real de Hostinger; verifica creación de oficina, ingreso por PIN y guardado de turnos tras desplegar.

Las dependencias de esta entrega incluyen Next.js 16.4.5 y mysql2 3.26.1. El 7 de diciembre de 2026, `npm audit` reportó 0 vulnerabilidades en el proyecto. Si ya subiste un ZIP anterior, sube este paquete actualizado y vuelve a desplegar para que Hostinger instale las versiones del `package-lock.json` nuevo.

Guía oficial: https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/
