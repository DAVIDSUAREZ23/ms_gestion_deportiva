-- Se ejecuta una sola vez, cuando el volumen de MySQL está vacío.
-- Cada microservicio tiene su propia base de datos.

-- Seguridad: Hibernate crea y actualiza sus tablas al arrancar
CREATE DATABASE IF NOT EXISTS security_ms_project CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Gestión deportiva: el esquema lo crean las migraciones de TypeORM (DB_RUN_MIGRATIONS=true)
CREATE DATABASE IF NOT EXISTS sports_ms_project CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
