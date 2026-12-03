# Microservicio de gestión deportiva (NestJS 12) sobre Alpine. NestJS 12 exige Node >= 24.9.
# Etapa 1: instala todo y compila. Etapa 2: solo dependencias de producción y el código compilado.

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig*.json nest-cli.json typeorm.config.ts ./
COPY src ./src
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node

# Configuración por variables de entorno (ver .env.example): PORT, DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME,
# MS_SECURITY, INTERNAL_SERVICE_KEY, MS_NOTIFICATIONS, CORS_ORIGIN, EPAYCO_*.
# Con DB_RUN_MIGRATIONS=true el servicio aplica las migraciones pendientes al arrancar.
ENV PORT=8282
EXPOSE 8282
CMD ["node", "dist/src/main"]
