"""Simulador del seguimiento de un partido (HU-GC-09).

Inicia sesión en el ms de seguridad, se conecta por WebSocket (Socket.IO, namespace /tracking) al
ms de gestión deportiva y envía cada cierto tiempo coordenadas aleatorias de los jugadores y de la pelota.
El servidor las guarda en la base de datos y las retransmite a las pizarras abiertas en el frontend.

Uso:
    python simulador_seguimiento.py --match 12 --ball 1 [--steps 120] [--interval 1] [--finish]

Variables de entorno opcionales: SECURITY_URL, SPORTS_URL, ADMIN_EMAIL, ADMIN_PASSWORD.
"""

import argparse
import os
import random
import sys
import time
from urllib.parse import urlsplit

import requests
import socketio

SECURITY_URL = os.getenv("SECURITY_URL", "http://localhost:8181")
SPORTS_URL = os.getenv("SPORTS_URL", "http://localhost:8282")
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@uc.edu.co")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Admin123!")
NAMESPACE = "/tracking"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Envía coordenadas aleatorias de un partido por WebSocket")
    parser.add_argument("--match", type=int, required=True, help="Id del partido")
    parser.add_argument("--ball", type=int, help="Id de la pelota (solo si el seguimiento no ha empezado)")
    parser.add_argument("--steps", type=int, default=120, help="Cuántos instantes enviar")
    parser.add_argument("--interval", type=float, default=1.0, help="Segundos entre cada envío")
    parser.add_argument("--finish", action="store_true", help="Finaliza el seguimiento al terminar")
    return parser.parse_args()


def login() -> str:
    response = requests.post(
        f"{SECURITY_URL}/api/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        timeout=10,
    )
    body = response.json() if response.content else {}
    if not response.ok or not body.get("accessToken"):
        sys.exit(f"No se pudo iniciar sesión ({response.status_code}): {body.get('message', 'revisa las credenciales')}")
    return body["accessToken"]


def call(sio: socketio.Client, event: str, payload: dict) -> dict:
    """Emite un evento y espera el acuse de recibo del servidor."""
    ack = sio.call(event, payload, namespace=NAMESPACE, timeout=15)
    if not ack or not ack.get("ok"):
        sys.exit(f"{event} rechazado ({ack.get('status') if ack else '?'}): {ack.get('message') if ack else 'sin respuesta'}")
    return ack["data"]


def random_spot() -> dict:
    """Coordenada al azar dentro del campo: x e y van de 0 a 100."""
    return {"x": round(random.uniform(1, 99), 2), "y": round(random.uniform(1, 99), 2)}


def main() -> None:
    args = parse_args()
    token = login()

    sio = socketio.Client()

    @sio.on("connect", namespace=NAMESPACE)
    def on_connect():
        print("Conectado al canal de seguimiento por WebSocket")

    @sio.on("tracking.error", namespace=NAMESPACE)
    def on_error(data):
        print("Error del servidor:", data)

    # Si SPORTS_URL tiene una ruta (p. ej. https://dominio/negocio, detrás de nginx), Socket.IO la tomaría
    # como namespace: se separa el origen del prefijo y el prefijo se usa solo como ruta del socket.
    parsed = urlsplit(SPORTS_URL)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    socket_path = f"{parsed.path.rstrip('/')}/socket.io"
    sio.connect(origin, namespaces=[NAMESPACE], socketio_path=socket_path,
                auth={"token": token}, transports=["websocket"], wait_timeout=15)  # el valor por defecto (1 s) no alcanza por internet

    board = call(sio, "tracking.board", {"matchId": args.match})
    if board["status"] == "FINISHED":
        sys.exit("El seguimiento de este partido ya finalizó.")
    if board["status"] == "NOT_STARTED":
        if not args.ball:
            sys.exit("El seguimiento no ha empezado: indica la pelota del partido con --ball <id>.")
        board = call(sio, "tracking.start", {"matchId": args.match, "ballId": args.ball})
        print(f"Seguimiento iniciado con la pelota {board['ball']['label']}")

    players = board["players"]
    if not players:
        sys.exit("El partido no tiene jugadores con contrato vigente en ninguno de los dos equipos.")
    match = board["match"]
    print(f"{match['homeTeam']['name']} vs {match['awayTeam']['name']}: {len(players)} jugadores. "
          f"Enviando {args.steps} instantes cada {args.interval} s...")

    for step in range(1, args.steps + 1):
        positions = [{"target": "PLAYER", "playerId": player["id"], **random_spot()} for player in players]
        ball = random_spot()
        positions.append({"target": "BALL", **ball})
        result = call(sio, "tracking.positions", {"matchId": args.match, "positions": positions})
        print(f"Instante {step}/{args.steps}: {result['saved']} posiciones guardadas · pelota en ({ball['x']}, {ball['y']})")
        time.sleep(args.interval)

    if args.finish:
        call(sio, "tracking.finish", {"matchId": args.match})
        print("Seguimiento finalizado. Las posiciones quedan guardadas.")
    sio.disconnect()


if __name__ == "__main__":
    main()
