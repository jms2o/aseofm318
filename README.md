# En equipo · Aseo y oficina

Aplicación Next.js para organizar turnos de aseo, notas con stickers e insumos de oficina. Cada integrante entra con un PIN; Joel administra al equipo. Las notas con fecha aparecen en el calendario y pueden exportarse a Google o Apple Calendar. Los compañeros pueden valorar turnos completados y consultar un ranking semanal (likes menos dislikes del lunes al domingo). Los comentarios siguen privados salvo que el autor permita compartir uno positivo y quien lo recibe elija publicarlo en su perfil; otros integrantes pueden darle un corazón una vez. Joel administra las solicitudes de insumos y los reembolsos de compras con ticket.

Joel puede agregar integrantes con PIN sin asignarles turnos de aseo. Desde Equipo puede activarlos o pausarlos para los próximos sorteos; si ya hay turnos futuros guardados, debe usar Organizar rotación para rebarajar los pendientes.

## Desarrollo

Requiere Node.js 24 y una base MySQL/MariaDB.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Configura las variables de `.env.local` para tu base de desarrollo e importa `schema.sql` únicamente en una base nueva. Usa una `ADMIN_SETUP_KEY` privada de al menos 24 caracteres. Los secretos y los datos de la oficina no forman parte del repositorio.

## Hostinger

Conecta este repositorio a la aplicación Node.js en hPanel, rama `main`, raíz del proyecto `/`. Selecciona Node.js 24, gestor `npm`, compilación `npm run build` y salida `.next`. Conserva las siete variables configuradas en Hostinger (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` y `ADMIN_SETUP_KEY`). Si la app y MySQL están en el mismo alojamiento, `DB_HOST=127.0.0.1`.

Importa `schema.sql` solo al instalar por primera vez en una base vacía. **No vuelvas a importarlo ni borres tablas al actualizar**: los turnos, PIN y notas se guardan en MySQL. En cada cambio, sube el commit a `main` y ejecuta el despliegue desde GitHub en Hostinger, o activa el despliegue automático allí si está disponible.

La primera petición autenticada de esta versión crea automáticamente la tabla `receipts` si no existe (el usuario MySQL necesita permiso `CREATE`). Para instalaciones nuevas, la tabla también está incluida en `schema.sql`. No hace falta volver a importar el esquema en una oficina ya activa.

Consulta [LEEME-HOSTINGER.md](LEEME-HOSTINGER.md) para la instalación y recuperación de acceso.
