# ms_gestion_deportiva

Microservicio NestJS del **Módulo Gestión Deportiva** (HU-GD-01 a HU-GD-08). Gestiona deportes y subdeportes, equipos, jugadores y habilidades, además de las relaciones entre ellos: equipo–deporte, contratos jugador–equipo con historial de traspasos y jugador–habilidad. También arma el perfil deportivo de cada jugador.

Sigue la estructura del ejemplo del curso (`backend-ucaldas/ms-cinema`): TypeORM con MySQL, migraciones y un `SecurityGuard` global que delega la autorización en `segurity_ms_Depor`.

## Requisitos

- **Node.js 24.9 o superior.** NestJS 12 se distribuye solo como ESM.
- MySQL 8.
- `segurity_ms_Depor` corriendo, porque valida el JWT y los permisos.

## Cómo ejecutarlo

```bash
cp .env.example .env        # y completar DB_* y MS_SECURITY
npm install
npm run migration:run       # crea las tablas
npm run start:dev           # http://localhost:8282/api
```

Otros comandos:

```bash
npm test                    # pruebas unitarias de las reglas de negocio
npm run lint
npm run migration:generate -- ./src/migrations/NombreDelCambio
```

## Seguridad

Cada petición pasa por `src/common/guards/security.guard.ts`. El guard envía el JWT a `POST {MS_SECURITY}/api/internal/security/permissions-validation` con `{ url, method }` y solo deja pasar la petición si la respuesta es `{ allowed: true }`.

Los permisos se registran en el ms de seguridad (`DatabaseSeeder`) con el formato `/api/sports/{id}`. Los roles `ADMIN` y `ADMIN_DEPORTIVO` los reciben todos. Las rutas públicas se marcan con `@Public()`; por ahora solo `GET /api/health`.

## Estructura

```
src/
  common/            guard, @Public, filtro de errores, pipe de validación, utilidades
  sports/ teams/ players/ skills/            catálogos (HU-GD-01, 02, 04, 06)
  team-sports/ player-contracts/ player-skills/   asociaciones (HU-GD-03, 05, 07)
  player-profiles/   perfil deportivo del jugador (HU-GD-08)
  migrations/
```

Cada recurso tiene `dto/`, `entities/`, `mappers/`, controlador, servicio y módulo:

- **Controladores:** solo reciben la petición y delegan.
- **Servicios:** contienen las reglas de negocio.
- **Mappers:** convierten entidad ↔ DTO; las entidades nunca salen por la API.

## Endpoints (prefijo `/api`)

| Recurso | Rutas |
|---|---|
| Deportes | `GET/POST /sports`, `GET/PATCH/DELETE /sports/:id`, `PATCH /sports/:id/status` |
| Equipos | `GET/POST /teams`, `GET/PATCH/DELETE /teams/:id`, `PATCH /teams/:id/status` |
| Jugadores | `GET/POST /players`, `GET/PATCH/DELETE /players/:id`, `PATCH /players/:id/status` |
| Habilidades | `GET/POST /skills`, `GET/PATCH/DELETE /skills/:id`, `PATCH /skills/:id/status` |
| Equipo–deporte | `POST /team-sports`, `DELETE /team-sports/:teamId/:sportId`, `GET /teams/:id/sports`, `GET /sports/:id/teams` |
| Contratos | `POST /player-contracts`, `PATCH /player-contracts/:id/release`, `GET /teams/:id/players`, `GET /players/:id/contracts` |
| Jugador–habilidad | `POST /player-skills`, `DELETE /player-skills/:playerId/:skillId`, `GET /players/:id/skills`, `GET /skills/:id/players` |
| Perfil | `GET /players/:id/profile` |

### Módulo Gestión de Competencias (HU-GC-01 a HU-GC-08)

| Recurso | Rutas |
|---|---|
| Escenarios | `GET/POST /venues`, `GET/PATCH/DELETE /venues/:id`, `PATCH /venues/:id/status` |
| Torneos (GC-01) | `GET/POST /tournaments`, `GET/PATCH/DELETE /tournaments/:id`, `PATCH /tournaments/:id/status` |
| Inscripciones (GC-02) | `POST /tournament-registrations`, `DELETE /tournament-registrations/:tournamentId/:teamId`, `GET /tournaments/:id/teams`, `GET /teams/:id/tournaments` |
| Fases (GC-03 y GC-05) | `POST /phases`, `GET/PATCH/DELETE /phases/:id`, `GET /tournaments/:id/phases` |
| Grupos (GC-04) | `POST /groups`, `GET/PATCH/DELETE /groups/:id`, `GET /phases/:id/groups`, `POST /group-teams`, `DELETE /group-teams/:groupId/:teamId` |
| Partidos (GC-06) | `POST /matches`, `GET /matches`, `GET/PATCH/DELETE /matches/:id`, `PATCH /matches/:id/result`, `PATCH /matches/:id/cancel`, `GET /phases/:id/matches` |
| Anotaciones (GC-07) | `POST /match-annotations`, `PATCH/DELETE /match-annotations/:id`, `GET /matches/:id/annotations` |
| Desarrollo (GC-08) | `GET /tournaments/:id/overview` |

Reglas principales de competencias:

- **Inscripciones:** el equipo debe practicar el deporte del torneo. Solo se inscribe o retira hasta el cierre de inscripciones y antes del inicio.
- **Fases:** de grupos (`GROUP_STAGE`) o finales (`KNOCKOUT`), con un orden único dentro del torneo.
- **Grupos:** solo admiten equipos inscritos, y un equipo no puede estar en dos grupos de la misma fase.
- **Partidos:**
  - Local y visitante deben ser distintos y estar inscritos, y la fecha debe caer dentro del torneo.
  - En fase de grupos, ambos equipos deben ser del mismo grupo. En fase final, cada partido ocupa una posición única en la llave y no puede terminar empatado.
- **Anotaciones:** el jugador debe tener contrato con uno de los dos equipos en la fecha del partido.
- **Tabla de posiciones:** 3 puntos por victoria y 1 por empate. Desempata la diferencia de gol, luego los goles a favor.
- **Notificaciones** (partido nuevo, anotación y resultado): pasan por `NotificationsService`, que decide a quién avisar y le pide el envío al ms de notificaciones (`POST {MS_NOTIFICATIONS}/send-match-notification`, con la cabecera `X-Internal-Key`). El envío no espera respuesta y un fallo solo se registra en el log; nunca rompe la operación.
  - **Partido nuevo (GC-06):** aficionados activos con boleto vigente en partidos ya finalizados y anteriores donde jugó alguno de los dos equipos.
  - **Anotación y resultado (GC-07):** aficionados activos con boleto vigente o apuesta pagada para el partido.
  - Variables: `MS_NOTIFICATIONS` y `NOTIFICATIONS_INTERNAL_KEY` (la misma de ms-notificaciones).

### Apuestas y monedero (HU-GC-11)

| Recurso | Rutas |
|---|---|
| Métodos de pago | `GET/POST /payment-methods`, `GET/PATCH /payment-methods/:id`, `PATCH /payment-methods/:id/status` |
| Pasarelas | `GET/POST /payment-gateways`, `GET/PATCH /payment-gateways/:id`, `PATCH /payment-gateways/:id/status` |
| Monedero del aficionado | `POST/GET /fans/me/wallet`, `GET /fans/me/wallet/movements`, `POST /fans/me/wallet/recharges` |
| Monedero (administración) | `GET /fans/:fanId/wallet`, `POST /wallets/:id/adjustments`, `PATCH /wallets/:id/status`, `DELETE /wallets/:id` |
| Métodos de pago del aficionado | `POST/GET /fans/me/payment-methods`, `GET/PATCH/DELETE /fans/me/payment-methods/:id`, `PATCH /fans/me/payment-methods/:id/status` |
| Métodos de pago (administración) | `GET /fans/:fanId/payment-methods` |
| Cuotas | `GET/POST/PUT /matches/:matchId/odds`, `PATCH /odds/:id` |
| Apuestas | `GET /bets/upcoming-matches`, `POST/GET /fans/me/bets`, `GET /fans/me/bets/:id`, `POST /fans/me/bets/:id/pay`, `GET /matches/:matchId/bets` |

Reglas principales del monedero:

- **Un monedero por aficionado:** se crea junto con el perfil; también se puede crear con `POST /fans/me/wallet`. La migración lo crea para los aficionados existentes.
- **Recargas:** entre 1.000 y 5.000.000 COP por operación. Se cobran con la pasarela simulada y el saldo solo se acredita si el pago se aprueba.
- **Ajustes:** solo el administrador, con motivo obligatorio y registrado en el historial. Un ajuste no puede dejar el saldo negativo.
- **Historial:** cada cambio de saldo genera un movimiento (`RECHARGE`, `BET_DEBIT`, `BET_WIN`, `BET_WIN_REVERSAL`, `BET_REFUND`, `ADJUSTMENT`). El monto es positivo si entra dinero y negativo si sale; `balanceAfter` guarda el saldo resultante.
- **Eliminar:** solo si el saldo es 0 y no tiene movimientos; si no, se desactiva. Un monedero inactivo no permite recargar, ajustar ni apostar.
- **Saldo negativo:** solo puede aparecer al revertir una ganancia ya gastada. `availableBalance` se muestra en 0 y no se puede apostar hasta recargar.

Reglas principales de los métodos de pago del aficionado:

- **Tipos:** solo `CARD`, `PSE` y `NEQUI`. El monedero no se registra aquí y `CASH` no se admite por no tener datos únicos verificables.
- **Datos obligatorios:**
  - `CARD`: número (13–19 dígitos y Luhn válido), titular, mes y año de vencimiento futuros y CVV de 3–4 dígitos.
  - `PSE`: banco, tipo de cuenta (`SAVINGS` o `CHECKING`), número de cuenta de 6–20 dígitos y titular.
  - `NEQUI`: celular colombiano de 10 dígitos que empiece por 3 y titular.
- **Datos sensibles:** nunca se guardan ni se devuelven el número completo ni el CVV. Solo se conservan los últimos 4, la máscara, la marca de la tarjeta y una huella SHA-256 de los datos normalizados.
- **Duplicados:** la huella es única entre todos los aficionados; dos personas no pueden registrar la misma tarjeta/cuenta. Al eliminar un método la huella se libera y el mismo dato se puede volver a registrar.
- **Baja lógica:** `DELETE` marca `deleted_at` y `active = false`; el registro se conserva para el historial de apuestas. Un método inactivo o eliminado no se puede usar para apostar.
- **Edición:** `PATCH` solo cambia el `alias`; `PATCH .../status` activa o desactiva. Para cambiar el número hay que eliminar y volver a agregar el método.
- **Propiedad:** cada aficionado solo ve y administra sus propios métodos; el administrador puede consultarlos con `GET /fans/:fanId/payment-methods`.

Reglas principales de apuestas:

- **Una apuesta viva por partido:** un aficionado no puede tener dos apuestas `PENDING_PAYMENT` o `ACTIVE` para el mismo partido. Si la anterior quedó `PAYMENT_FAILED` o `VOID`, puede apostar de nuevo.
- **Partido abierto:** solo se apuesta a partidos `SCHEDULED` con fecha futura.
- **Cuotas:** las define el administrador y solo se editan mientras el partido está programado. La cuota se congela al apostar; las apuestas existentes no cambian si luego se edita.
  - Se pueden enviar al crear el partido con el campo `odds` de `POST /matches`.
  - `PUT /matches/:matchId/odds` guarda el set completo: crea o actualiza las selecciones enviadas y desactiva las que no vengan.
  - `GET /matches` permite filtrar por `status`, `tournamentId` y `phaseId`, e incluye las cuotas de cada partido.
- **Monto:** entre 1.000 y 1.000.000 COP. La ganancia potencial (`amount * odds`) la calcula el servidor.
- **Pago:** si se envía `fanPaymentMethodId`, la apuesta se cobra a ese método del aficionado con una pasarela activa; si se omite, se debita del monedero en la misma transacción que crea la apuesta. Un método ajeno, inactivo o eliminado responde 400/404. Si se paga con el monedero se registra `WALLET`/`NONE`; si se paga con tarjeta/PSE/Nequi se guarda el tipo, el método usado y un snapshot legible (`payment_method_label` y `payment_method_masked`).
- **Estados:** con monedero la apuesta nace `ACTIVE`; con un método guardado nace `PENDING_PAYMENT`, pasa a `ACTIVE` si la pasarela aprueba o a `PAYMENT_FAILED` si rechaza. La apuesta rechazada se puede reintentar con `POST /fans/me/bets/:id/pay`, que repite el método original; si ya no está disponible, el aficionado debe elegir otro.
- **Liquidación:** al registrar o corregir el resultado, `MatchesService` llama a `BetsService.settleMatch`. Ganar acredita `potentialPayout` al monedero sin importar el método de pago; corregir `WON` a `LOST` revierte la ganancia; `LOST` a `WON` la acredita; `WON` a `WON` no repite el abono.
- **Anulación:** al cancelar el partido, las apuestas `ACTIVE` devuelven el monto al monedero, sin importar si se pagaron con monedero o con tarjeta/PSE/Nequi.
- **Concurrencia:** el débito bloquea la fila del aficionado y la del monedero (`SELECT ... FOR UPDATE`), así dos apuestas simultáneas no pueden gastar el mismo saldo.
- **Migración:** `1796100000000-AddFanPaymentMethods` crea `fan_payment_methods` y agrega a `bets` la referencia al método usado y su snapshot (`payment_method_label`, `payment_method_masked`). Las apuestas existentes reciben una etiqueta legible según el catálogo.
- **Notificaciones:** los avisos de anotación y resultado incluyen también a los apostadores con pago aprobado.

### Seguimiento del partido en la pizarra (HU-GC-09)

| Método | Ruta | Descripción |
|---|---|---|
| `POST/GET/PATCH/DELETE` | `/balls`, `/balls/:id`, `/balls/:id/status` | Catálogo de pelotas (código único y deporte). Una pelota usada en partidos no se elimina, se desactiva. |
| `GET` | `/matches/:id/tracking` | Pizarra: jugadores del partido (contrato vigente con local o visitante), pelota, estado y última posición de cada uno. |
| `POST` | `/matches/:id/tracking` | Inicia el seguimiento con `{ ballId }`; la pelota debe ser del deporte del torneo. |
| `PATCH` | `/matches/:id/tracking/finish` | Finaliza sin borrar nada: solo deja de aceptar posiciones. |
| `POST` | `/matches/:id/positions` | `{ positions: [{ target: PLAYER\|BALL, playerId?, x, y }] }` con `x`, `y` de 0 a 100. Se publica en el evento Socket.IO `match_tracking`. |
| `GET` | `/matches/:id/positions?limit=` | Recorrido registrado en orden cronológico. |

**Coordenadas por WebSocket (script de Python):** el script `scripts/simulador_seguimiento.py` inicia sesión, se conecta con `python-socketio` al namespace `/tracking` y envía coordenadas aleatorias con los eventos `tracking.board`, `tracking.start`, `tracking.positions` y `tracking.finish` (cada evento se autoriza con el mismo permiso de su endpoint REST). El servidor guarda las posiciones y las retransmite a las pizarras en el evento `match_tracking`.

```bash
python -m venv scripts/.venv
scripts/.venv/Scripts/pip install -r scripts/requirements.txt
scripts/.venv/Scripts/python scripts/simulador_seguimiento.py --match <id> --ball <id> --steps 120 --interval 1
```

### Escenarios y venta de entradas (HU-GE-01 a HU-GE-05)

- Un escenario puede estar dentro de otro (`parentId`, un solo nivel); se registran ciudad, dirección y descripción. `GET /venues/:id` trae sus escenarios internos y cuántas localidades, torneos y partidos tiene. Solo se elimina si no tiene nada de eso.
- `GET /venues/:id/tournaments`: torneos en los que se usa un escenario. `GET /venue-sections/:id`: detalle de una localidad con sus boletos vigentes.
- `PATCH /matches/:id/ticket-sales` `{ enabled }` abre o cierra la venta de un partido.
- **Venta de entradas con ePayco:** `POST /fans/me/tickets` reserva el cupo 15 minutos y devuelve el checkout de ePayco con el valor exacto. El aficionado paga en ePayco (modo pruebas, tarjetas de prueba de ePayco) y ePayco le envía el correo. La confirmación llega por `POST /payments/epayco/confirmation` (pública, la llama ePayco; requiere URL pública) o al volver a la página de respuesta con `POST /fans/me/tickets/epayco/verify { refPayco }`, que consulta la transacción en ePayco. En ambos casos se valida la firma (`P_CUST_ID_CLIENTE` y `P_KEY`), la factura y el valor, y queda registrada en `epayco_transactions`. Variables: `EPAYCO_PUBLIC_KEY`, `EPAYCO_P_CUST_ID_CLIENTE`, `EPAYCO_P_KEY`, `EPAYCO_TEST`, `EPAYCO_RESPONSE_URL` y `EPAYCO_CONFIRMATION_URL` (ver `.env.example`).
- Apuestas: se liquidan una sola vez con el primer resultado oficial y guardan `settledAmount` (monto × cuota, 0 o lo devuelto). `PATCH /fans/me/bets/:id/cancel` cancela antes del partido y devuelve lo cobrado al monedero. Se avisa al aficionado al registrar y al liquidar.

### Herencia Persona → Hincha / Jugador

`persons` es la tabla padre con los datos comunes (usuario, documento, nombres, nacimiento, correo y teléfono); `fans` y `players` son tablas hijas con lo propio de cada perfil (`person_id` único). Una misma persona puede ser hincha y jugador a la vez. Quien se registra con su correo completa su perfil:

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/persons/me` | Persona del usuario y sus perfiles (`roles`: `HINCHA`, `JUGADOR`). |
| `PUT` | `/persons/me` | Crea o actualiza los datos personales. Si el administrador ya registró a esa persona como jugador con el mismo documento, la cuenta se enlaza a ella. |
| `POST` | `/persons/me/fan` | Agrega el perfil de hincha. |
| `POST` | `/persons/me/player` | Agrega el perfil de jugador (exige documento y fecha de nacimiento). |

Al crear un jugador, el administrador reutiliza la persona con ese documento si ya existe (por ejemplo, un hincha registrado).

### Chat entre aficionados

| Recurso | Rutas |
|---|---|
| Búsqueda de perfiles | `GET /fans/search?q=nombre&limit=20&offset=0` |
| Privacidad | `PATCH /fans/me/privacy` con `{ "allowStrangerMessages": false }` |
| Amistades | `POST /fans/me/friend-requests`, `GET /fans/me/friend-requests/received`, `GET /fans/me/friend-requests/sent`, `PATCH /fans/me/friend-requests/:id/accept`, `PATCH .../:id/reject`, `PATCH .../:id/cancel`, `GET /fans/me/friends` |
| Bloqueos | `POST/GET /fans/me/blocks`, `DELETE /fans/me/blocks/:blockedFanId` |
| Conversaciones | `GET /fans/me/conversations`, `GET /fans/me/conversations/requests`, `PATCH /fans/me/conversations/:id/accept`, `PATCH .../:id/decline` |
| Mensajes | `POST /fans/me/messages` con `{ "recipientFanId": 2, "content": "Hola" }`, `GET /fans/me/conversations/:id/messages?before=123&limit=30`, `PATCH /fans/me/conversations/:id/read` |

Reglas principales del chat:

- **Búsqueda:** solo devuelve aficionados activos, excluye al propio usuario y a quienes tengan un bloqueo en cualquier dirección. Incluye `isFriend`, `friendRequestPending`, `online` y `lastSeenAt`.
- **Amistad:** no se puede enviar una solicitud a sí mismo, a un bloqueado, ni duplicar una pendiente o una amistad existente. Solo el destinatario acepta/rechaza; solo el remitente cancela.
- **Bloqueo:** cancela las solicitudes de amistad pendientes y marca como `BLOCKED` las conversaciones activas o solicitadas entre ambos. Mientras exista un bloqueo en cualquier dirección no se puede buscar, solicitar amistad, conversar ni verse en la lista de amigos. Al desbloquear, si el otro ya no bloquea, la conversación se rehabilita: ambos `ACTIVE` si siguen siendo amigos; si no, quien desbloquea queda `ACTIVE` y el otro `REQUESTED`.
- **Mensajes de desconocidos:** si el receptor tiene `allowStrangerMessages = false`, responde 403. Si lo permite, el primer mensaje crea una conversación con el receptor en `REQUESTED`; este puede aceptarla o rechazarla. Responder a una solicitud equivale a aceptarla.
- **Límite:** un remitente puede tener como máximo **5 solicitudes de mensaje pendientes a desconocidos** (globales). Al llegar al límite responde 409 hasta que alguna se acepte, rechace o cancele.
- **Conversaciones:** son directas y únicas por par (`pair_key` ordenado). Solo los participantes con estado `ACTIVE` pueden leer y escribir; las conversaciones `DECLINED` o `BLOCKED` no aparecen en la bandeja.
- **Mensajes:** texto plano de hasta 2.000 caracteres. La lista se pagina con `before` (id del mensaje más antiguo ya cargado) y `limit` (máximo 100). `lastReadAt` alimenta el contador de no leídos.
- **Notificaciones por correo:** solo se piden a `ms_notificaciones` cuando el receptor está desconectado. Hay un cooldown de 5 minutos por receptor. Las solicitudes no incluyen el contenido del mensaje; los mensajes de conversaciones aceptadas incluyen un resumen de hasta 120 caracteres. Un fallo del correo nunca rompe el envío del mensaje.

### Eventos de chat (Socket.IO)

El chat usa el namespace `/chat` del mismo servidor HTTP. El cliente se autentica con el JWT en `auth.token` o en la cabecera `Authorization: Bearer ...`:

```js
const socket = io('http://localhost:8282/chat', { auth: { token } });
```

| Dirección | Evento | Contenido |
|---|---|---|
| Servidor → cliente | `chat.connected` | `{ fanId, online }` |
| Servidor → cliente | `chat.presence.snapshot` | Lista de `{ fanId, online, lastSeenAt }` de sus amigos |
| Servidor → cliente | `chat.presence.updated` | `{ fanId, online, lastSeenAt }` cuando un amigo entra o sale |
| Servidor → cliente | `chat.message.new` | `{ message, conversation }` |
| Servidor → cliente | `chat.friend_request.new` / `chat.friend_request.updated` | `{ request }` |
| Servidor → cliente | `chat.conversation.updated` | `{ conversation }` |
| Servidor → cliente | `chat.typing` | `{ conversationId, fanId }` |
| Servidor → cliente | `chat.error` | `{ message }` y cierra la conexión |
| Cliente → servidor | `chat.read` | `{ conversationId }` |
| Cliente → servidor | `chat.typing` | `{ conversationId }` |

La presencia se guarda en memoria del proceso y `lastSeenAt` en `fan_presences`. Si el microservicio escala horizontalmente, hay que reemplazar el mapa en memoria por un adaptador compartido (por ejemplo Redis) para que todos los nodos vean el mismo estado y los eventos lleguen a cualquier instancia.

## Reglas principales

- **Unicidad:** los nombres de deportes, equipos y habilidades no se repiten, sin importar mayúsculas. El documento del jugador también es único.
- **Activar o desactivar:** siempre se puede.
- **Eliminar:** solo si el registro no tiene información asociada; si la tiene, responde 409 y sugiere desactivarlo.
- **Subdeportes:** solo se permite un nivel.
- **Contratos:**
  - Un jugador tiene un solo contrato vigente.
  - Retirarlo guarda `releasedAt` y conserva el contrato como historial de traspasos.
- **Asociaciones:** exigen que los dos registros existan y estén activos, y no permiten duplicados.
- **Errores:** todos usan el mismo formato que el ms de seguridad: `{ timestamp, status, error, message, details? }`.

## Eventos en tiempo real (Socket.IO)

El microservicio expone un canal Socket.IO en el mismo puerto (8282), sin prefijo `/api`. Al crear o cancelar un partido, registrar su resultado o una anotación, `LiveEventsGateway` emite `new_notification` con `{ type, message, tournamentId, matchId }` a todos los clientes conectados. Los datos son públicos (marcadores y anotaciones). El `SecurityGuard` solo protege HTTP y deja pasar los eventos del gateway.

Cliente de prueba (Node): `io('http://localhost:8282', { transports: ['websocket'] }).on('new_notification', console.log)`.

## Requisitos de servicios externos

### ms_notificaciones

Debe exponer `POST /send-chat-notification` sobre la misma base configurada en `MS_NOTIFICATIONS`, autenticado con la cabecera `X-Internal-Key: <NOTIFICATIONS_INTERNAL_KEY>`.

```json
{
  "recipients": ["aficionado@correo.com"],
  "subject": "Nuevo mensaje de Ana",
  "message": "Ana te envió un mensaje en la plataforma.",
  "details": ["Hola, ¿cómo estás?", "Conversación #12. Ingresa al chat para responder."]
}
```

- `recipients` puede traer uno o más correos; el servicio puede enviar un correo por destinatario.
- `subject`, `message` y `details` son texto plano. `details` puede venir vacío.
- Responder 2xx cuando el envío se haya encolado o realizado. `ms_gestion_deportiva` no espera la respuesta: si falla, solo lo registra en el log y el mensaje de chat igual se guarda.
- Si se prefiere reutilizar `POST /send-match-notification`, basta cambiar `SEND_CHAT_NOTIFICATION_PATH` en `src/notifications/notifications.client.ts`; se recomienda un endpoint separado para no mezclar plantillas de partidos con las de chat.
- La clave `NOTIFICATIONS_INTERNAL_KEY` debe coincidir en ambos microservicios. Esta llamada es servidor a servidor, no lleva JWT de usuario ni requiere CORS.
- No hace falta que `ms_notificaciones` consulte el chat: recibe el correo, el asunto y el texto ya resueltos.

### segurity_ms_Depor

1. **Validación HTTP (ya existente):** `POST /api/internal/security/permissions-validation` con `{ url, method }`, `Authorization: Bearer <jwt>` y `X-Internal-Key: <INTERNAL_SERVICE_KEY>`, respuesta `{ allowed, userId }`. Hay que registrar para el rol `AFICIONADO` los permisos de las rutas nuevas:
   - `GET /api/fans/search`
   - `PATCH /api/fans/me/privacy`
   - `POST/GET /api/fans/me/friend-requests`, `GET /api/fans/me/friend-requests/received`, `GET /api/fans/me/friend-requests/sent`, `PATCH /api/fans/me/friend-requests/:id/accept|reject|cancel`
   - `GET /api/fans/me/friends`
   - `POST/GET /api/fans/me/blocks`, `DELETE /api/fans/me/blocks/:blockedFanId`
   - `GET /api/fans/me/conversations`, `GET /api/fans/me/conversations/requests`, `PATCH /api/fans/me/conversations/:id/accept|decline`
   - `POST /api/fans/me/messages`, `GET /api/fans/me/conversations/:id/messages`, `PATCH /api/fans/me/conversations/:id/read`
   - `POST/GET /api/fans/me/payment-methods`, `GET/PATCH/DELETE /api/fans/me/payment-methods/:id`, `PATCH /api/fans/me/payment-methods/:id/status`
   - `GET /api/fans/:fanId/payment-methods` (solo administración)
   - `GET /api/fans/me` (se usa para validar el WebSocket)
   - Las rutas de administración existentes no cambian.

2. **Validación del WebSocket:** `ChatGateway` no pasa por `SecurityGuard` porque es un canal Socket.IO. `ChatAuthService` llama al mismo endpoint de permisos con `{ url: CHAT_AUTH_VALIDATION_URL, method: CHAT_AUTH_VALIDATION_METHOD }` (por defecto `GET /api/fans/me`). El servicio de seguridad debe:
   - Aceptar la clave interna.
   - Validar el JWT y devolver `allowed: true` solo si el rol `AFICIONADO` tiene permiso para esa ruta.
   - Devolver `userId` numérico; el gateway busca el perfil de aficionado con ese `userId` y rechaza la conexión si no existe o está inactivo.
   - Responder 401 para un token inválido o expirado.

3. **Variables compartidas:** `INTERNAL_SERVICE_KEY` debe ser la misma en ambos microservicios y `MS_SECURITY` debe apuntar a la base del servicio de seguridad. Si cambia la ruta usada para validar el WebSocket, actualizar `CHAT_AUTH_VALIDATION_URL` y registrar el permiso correspondiente.

4. **Patrón de rutas:** los permisos se comparan contra `request.path`, que incluye el prefijo `/api`. Las rutas con `:id` deben registrarse con el mismo patrón que usa el seeder del servicio de seguridad para que se resuelvan correctamente.

### Migración y variables del chat

- Ejecutar `npm run migration:run` para crear `fan_presences`, `fan_blocks`, `friend_requests`, `conversations`, `conversation_participants`, `messages` y la columna `fans.allow_stranger_messages`.
- Variables usadas: `MS_NOTIFICATIONS`, `NOTIFICATIONS_INTERNAL_KEY`, `MS_SECURITY`, `INTERNAL_SERVICE_KEY`, `CHAT_AUTH_VALIDATION_URL`, `CHAT_AUTH_VALIDATION_METHOD` y `CORS_ORIGIN`.

## Reportes SQL

Las consultas de reporte viven en `repositories/` de cada módulo (`MatchAnnotationsRepository`, `TicketsRepository`) y usan `DataSource.query`; el CRUD sigue con `Repository<T>`. Reporte nuevo: `GET /api/tournaments/:id/top-scorers?limit=10`.
