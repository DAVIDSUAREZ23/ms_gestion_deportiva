# Microservicio de gestion deportiva (NestJS 12). NestJS 12 exige Node >= 24.9.
# Etapa 1: instala todo y compila. Etapa 2: solo dependencias de produccion y el codigo compilado.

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

# Configuracion por variables de entorno desde el docker-compose (DB_*, MS_SECURITY, EPAYCO_*, ...).
# Con DB_RUN_MIGRATIONS=true aplica las migraciones pendientes al arrancar.
ENV PORT=8282
EXPOSE 8282
CMD ["node", "dist/src/main"]
