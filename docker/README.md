# Aegis Sport en Docker

Todo el sistema corre en 5 contenedores definidos en `docker-compose.yml`:

| Servicio | Imagen base | Puerto en el equipo | Qué es |
|---|---|---|---|
| `mysql` | `mysql:8.4` | 3308 | Base de datos con `security_ms_project` y `sports_ms_project` |
| `seguridad` | `eclipse-temurin:17-jre-alpine` | 8181 | Microservicio de seguridad (Spring Boot) |
| `negocio` | `node:24-alpine` | 8282 | Microservicio de gestión deportiva (NestJS); aplica sus migraciones al arrancar |
| `notificaciones` | `python:3.12-alpine` | 5000 | Microservicio de notificaciones (Flask + gunicorn) |
| `frontend` | `node:24-alpine` | 3000 | Frontend (Next.js, salida standalone) |

## Requisitos

- Docker Desktop encendido.
- Los 4 repositorios clonados uno al lado del otro en la misma carpeta: `segurity_ms_Depor`, `ms_gestion_deportiva`, `ms_notificacionesP` (rama `main`) y `Admi_Deportiva`. El `docker-compose.yml` está en `ms_gestion_deportiva/docker/` y apunta a los demás con rutas relativas.

## Cómo levantarlo

1. Entra a esta carpeta (`cd ms_gestion_deportiva/docker`), copia `.env.example` a `.env` y completa las claves (`MYSQL_ROOT_PASSWORD`, `INTERNAL_SERVICE_KEY`, `NOTIFICATIONS_INTERNAL_KEY`). Para pagar boletos, cada uno pone las llaves de su propia cuenta de pruebas de ePayco (`EPAYCO_PUBLIC_KEY`, `EPAYCO_P_CUST_ID_CLIENTE` y `EPAYCO_P_KEY`, del panel de ePayco > Integraciones > Llaves API).
2. Construye y levanta todo:

   ```bash
   docker compose up -d --build
   ```

3. Abre http://localhost:3000 e inicia sesión con el administrador que siembra el ms de seguridad.

Comandos útiles:

```bash
docker compose ps                 # estado de los contenedores
docker compose logs -f negocio    # registro de un servicio
docker compose down               # detiene todo (los datos quedan en el volumen mysql-data)
docker compose down -v            # detiene todo y BORRA la base de datos
```

## Probar las HU sin interfaz (Postman)

Las HU que según Observaciones no llevan pantalla (métodos de pago, escenarios, escenarios del torneo y localidades, además de deporte, habilidad, fase y grupo) se prueban con la colección `postman/Aegis_Sport_Backend.postman_collection.json`:

- En Postman: Importar → seleccionar el archivo → ejecutar la colección completa (Run collection), en orden. La carpeta 00 inicia sesión y guarda el token.
- Por consola: `npx newman run ../postman/Aegis_Sport_Backend.postman_collection.json`

Funciona igual con Docker o con los servicios corriendo en local (usa los puertos 8181 y 8282).

## Notas

- La base arranca vacía: seguridad crea sus tablas y siembra roles, permisos y el administrador; negocio crea su esquema con las migraciones.
- Los correos quedan en modo de prueba (`MAIL_DRY_RUN=1`). Para enviarlos por Gmail, pon `MAIL_DRY_RUN=0` y deja `credentials.json` y `token.pickle` en `ms_notificacionesP/credentials/` (carpeta del repo vecino).
- Las URL del navegador (`NEXT_PUBLIC_*`) se fijan al construir el frontend; si cambias los puertos, vuelve a construir con `docker compose up -d --build frontend`.
- Para que ePayco llame la URL de confirmación hace falta exponer el puerto 8282 a internet (por ejemplo con un túnel) y ponerla en `EPAYCO_CONFIRMATION_URL`.
- El simulador de la pizarra se ejecuta fuera de Docker: `python ../scripts/simulador_seguimiento.py --match <id> --ball <id>`.
