// Simulador de posiciones para la pizarra del partido (HU-GC-09).
// Inicia sesión como administrador, abre el seguimiento del partido (si hace falta) y envía cada cierto tiempo
// la posición de todos los jugadores y de la pelota, como lo haría un sistema de rastreo real.
//
// Uso:
//   npm run simulate:tracking -- --match 12 --ball 1 [--steps 120] [--interval 1000] [--finish]
//
// Variables de entorno (opcionales): SECURITY_URL, SPORTS_URL, ADMIN_EMAIL, ADMIN_PASSWORD.
// Por defecto usa los servicios locales y el administrador que siembra el ms de seguridad.

const SECURITY_URL = process.env.SECURITY_URL ?? 'http://localhost:8181';
const SPORTS_URL = process.env.SPORTS_URL ?? 'http://localhost:8282';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@uc.edu.co';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'Admin123!';

const args = parseArgs(process.argv.slice(2));
const matchId = Number(args.match);
if (!Number.isInteger(matchId) || matchId <= 0) {
  console.error('Indica el partido: --match <id>');
  process.exit(1);
}
const steps = Number(args.steps ?? 120);
const intervalMs = Number(args.interval ?? 1000);

const token = await login();
let board = await api('GET', `/api/matches/${matchId}/tracking`);

if (board.status === 'FINISHED') {
  console.error('El seguimiento de este partido ya finalizó.');
  process.exit(1);
}
if (board.status === 'NOT_STARTED') {
  if (!args.ball) {
    console.error('El seguimiento no ha empezado: indica la pelota del partido con --ball <id>.');
    process.exit(1);
  }
  board = await api('POST', `/api/matches/${matchId}/tracking`, { ballId: Number(args.ball) });
  console.log(`Seguimiento iniciado con la pelota ${board.ball.label}.`);
}
if (board.players.length === 0) {
  console.error('El partido no tiene jugadores con contrato vigente en ninguno de los dos equipos.');
  process.exit(1);
}

console.log(`${board.match.homeTeam.name} vs ${board.match.awayTeam.name}: ${board.players.length} jugadores. Enviando ${steps} instantes cada ${intervalMs} ms…`);

// Cada jugador arranca en su mitad del campo; la pelota en el centro
const state = new Map(board.players.map((player, index) => [player.id, startingSpot(player, index)]));
const ball = { x: 50, y: 50 };
let carrier = board.players[0].id;

for (let step = 1; step <= steps; step++) {
  if (Math.random() < 0.12) {
    carrier = board.players[Math.floor(Math.random() * board.players.length)].id;
  }
  for (const [playerId, spot] of state) {
    wander(spot, playerId === carrier ? 3.5 : 2);
  }
  // La pelota sigue de cerca al jugador que la lleva
  const owner = state.get(carrier);
  ball.x = clamp(owner.x + (Math.random() - 0.5) * 3);
  ball.y = clamp(owner.y + (Math.random() - 0.5) * 3);

  const positions = [
    ...[...state].map(([playerId, spot]) => ({ target: 'PLAYER', playerId, x: round(spot.x), y: round(spot.y) })),
    { target: 'BALL', x: round(ball.x), y: round(ball.y) },
  ];
  await api('POST', `/api/matches/${matchId}/positions`, { positions });
  process.stdout.write(`\rInstante ${step}/${steps} · pelota en (${round(ball.x)}, ${round(ball.y)})   `);
  await sleep(intervalMs);
}
console.log();

if (args.finish) {
  await api('PATCH', `/api/matches/${matchId}/tracking/finish`);
  console.log('Seguimiento finalizado. Las posiciones quedan guardadas.');
}

async function login() {
  const response = await fetch(`${SECURITY_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.accessToken) {
    console.error(`No se pudo iniciar sesión (${response.status}): ${body.message ?? 'revisa las credenciales o desactiva el 2FA'}`);
    process.exit(1);
  }
  return body.accessToken;
}

async function api(method, path, body) {
  const response = await fetch(`${SPORTS_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error(`\n${method} ${path} → ${response.status}: ${data.message ?? 'error'}`);
    process.exit(1);
  }
  return data;
}

function startingSpot(player, index) {
  const ownHalf = player.side === 'HOME' ? 25 : 75;
  return { x: clamp(ownHalf + (Math.random() - 0.5) * 30), y: clamp(10 + ((index * 17) % 80)) };
}

function wander(spot, step) {
  spot.x = clamp(spot.x + (Math.random() - 0.5) * step * 2);
  spot.y = clamp(spot.y + (Math.random() - 0.5) * step * 2);
}

function clamp(value) {
  return Math.min(Math.max(value, 1), 99);
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(argv) {
  const parsed = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    parsed[key] = next && !next.startsWith('--') ? (i++, next) : true;
  }
  return parsed;
}
