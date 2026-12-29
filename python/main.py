"""
main.py — Backend FastAPI del sistema "Visor de Pádel" (Puerto 3000).

Equivale a `Servidor.py` del repositorio original, pero ampliado con todo lo
que fuimos agregando en la versión React:

* Identidad del club (logo, título, subtítulo) y URL **global** del tanteador.
* Jugadores: ficha completa (foto, apodo, posición, categoría, teléfono,
  género, notas) + validación de nombre y apellido obligatorios.
* Ranking por categoría con ajustes manuales de puntos (motivo obligatorio)
  y ascensos / descensos sugeridos y aplicables.
* Partidos: al pasar a `en_juego` se sincronizan los nombres con el tanteador
  (`POST /api/state`), más `Auto` (leer marcador) y `Reset` (`POST /api/press`).
* Desafíos: carga rápida, tablero, integración con el tanteador y con el Visor TV.
* Grupos de pádel: catálogo de productos, pedidos, cuenta corriente, entregas
  parciales y liquidación.
* Visor TV configurable (uno o varios torneos) y persistencia en JSON.

Ejecutar:
    cd python
    pip install -r requirements.txt
    python main.py            # http://localhost:3000
"""
from __future__ import annotations

import os
from datetime import datetime
from copy import deepcopy
from typing import Any, Dict, List, Optional

from fastapi import Body, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

import logic
import storage
import tanteador as tanteador_client

PUERTO = int(os.environ.get("PORT", "3000"))
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "dist"))
STATIC_DIR = os.path.join(BASE_DIR, "static")
INDEX_CANDIDATES = (
    os.path.join(DIST_DIR, "index.html"),
    os.path.join(STATIC_DIR, "index.html"),
)


def _resolver_index() -> Optional[str]:
    for ruta in INDEX_CANDIDATES:
        if os.path.exists(ruta):
            return ruta
    return None

app = FastAPI(
    title="Visor de Pádel · API Python",
    version="1.0.0",
    description="Backend FastAPI del gestor de torneos, desafíos, ranking y grupos de pádel.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# WebSocket: avisa a las pantallas conectadas que el estado cambió
# ---------------------------------------------------------------------------
class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: Dict[str, Any]) -> None:
        caidas = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                caidas.append(connection)
        for connection in caidas:
            self.disconnect(connection)


manager = ConnectionManager()


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _estado() -> Dict[str, Any]:
    return storage.load_state()


def _guardar(state: Dict[str, Any]) -> Dict[str, Any]:
    return storage.save_state(state)


async def _avisar(tipo: str) -> None:
    await manager.broadcast({"tipo": tipo, "fecha": storage.ahora_iso()})


def _error(mensaje: str, status: int = 400) -> None:
    raise HTTPException(status_code=status, detail=mensaje)


def _torneo(state: Dict[str, Any], torneo_id: str) -> Dict[str, Any]:
    for torneo in state.get("torneos", []):
        if torneo.get("id") == torneo_id:
            return torneo
    _error("Torneo no encontrado", 404)
    raise AssertionError  # inalcanzable


def _buscar(lista: List[Dict[str, Any]], id_: str, entidad: str) -> Dict[str, Any]:
    for item in lista:
        if item.get("id") == id_:
            return item
    _error(f"{entidad} no encontrado/a", 404)
    raise AssertionError


def _tanteador_url(state: Dict[str, Any], torneo: Optional[Dict[str, Any]] = None) -> str:
    return tanteador_client.url_tanteador(state, torneo)


def _partido(torneo: Dict[str, Any], partido_id: str) -> Dict[str, Any]:
    return _buscar(torneo.get("partidos", []), partido_id, "Partido")


def _aplicar_sync(state: Dict[str, Any], torneo: Dict[str, Any], partido: Dict[str, Any], sync: Dict[str, Any]) -> None:
    partido["tanteador_estado"] = sync.get("estado")
    partido["tanteador_mensaje"] = sync.get("mensaje")


def _sincronizar_con_reset(state: Dict[str, Any], torneo: Dict[str, Any], anterior: Optional[Dict[str, Any]], partido: Dict[str, Any]) -> Dict[str, Any]:
    """Al ponerse en juego (o cambiar de cancha) se reinicia el tanteador a 0 y después se envían los nombres."""
    entra_en_juego = not anterior or anterior.get("estado") != "en_juego" or anterior.get("cancha") != partido.get("cancha")
    prefijo = ""
    if entra_en_juego:
        reset = tanteador_client.reiniciar(state, partido.get("cancha"))
        if reset.get("ok"):
            prefijo = "Marcador reiniciado a 0. "
    sync = tanteador_client.sincronizar_partido(state, torneo, partido)
    return {**sync, "mensaje": f"{prefijo}{sync.get('mensaje', '')}", "reiniciado": bool(prefijo)}


# ===========================================================================
# SALUD Y ESTADO COMPLETO
# ===========================================================================
@app.get("/api/health")
async def health() -> Dict[str, Any]:
    return {"ok": True, "app": "visor-padel-python", "version": "1.0.0", "puerto": PUERTO}


def _ip_lan() -> str:
    """IP de red (LAN) de la PC donde corre el sistema, para armar los QR."""
    import socket
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


@app.get("/api/red")
async def red() -> Dict[str, Any]:
    ip = _ip_lan()
    return {"ip": ip, "puerto": PUERTO, "url": f"http://{ip}:{PUERTO}"}


@app.get("/api/state")
async def get_state() -> Dict[str, Any]:
    return _estado()


@app.put("/api/state")
async def put_state(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Reemplaza el estado completo (la app React lo usa como espejo de sincronización)."""
    state = _guardar(payload)
    await _avisar("estado_actualizado")
    return {"ok": True, "estado": state}


# ===========================================================================
# PEDIDOS DE CANCHA (menú digital del celular)
# ===========================================================================
def _limpiar_texto(valor: Any, largo: int) -> str:
    return str(valor or "").strip()[:largo]


@app.post("/api/pedidos")
async def crear_pedido(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Alta de un pedido desde el celular del cliente.

    Solo agrega: los precios y nombres salen del stock del club (el celular no los decide),
    el estado siempre arranca en «nuevo» y nunca se toca nada más del estado.
    """
    estado = _estado()
    stock = {i.get("id"): i for i in (estado.get("stock") or []) if i.get("activo", True) is not False}
    items: List[Dict[str, Any]] = []
    for crudo in payload.get("items") or []:
        item = stock.get((crudo or {}).get("itemId"))
        if not item:
            continue
        try:
            cantidad = int(crudo.get("cantidad") or 0)
        except (TypeError, ValueError):
            cantidad = 0
        if cantidad < 1:
            continue
        items.append({
            "itemId": item["id"], "nombre": item.get("nombre", ""),
            "precio": float(item.get("precio") or 0), "cantidad": min(cantidad, 20),
        })
    if not items:
        _error("El pedido no tiene productos válidos.")

    ahora = datetime.now()
    marca = ahora.isoformat(timespec="seconds")
    es_cancha = payload.get("esCancha") is not False
    destino = _limpiar_texto(payload.get("cancha"), 60) or ("Cancha 1" if es_cancha else "Mostrador")
    pedido = {
        "id": _limpiar_texto(payload.get("id"), 40) or f"ped_{int(ahora.timestamp() * 1000)}",
        "codigo": _limpiar_texto(payload.get("codigo"), 12),
        "creado": marca,
        "fecha": ahora.strftime("%Y-%m-%d"),
        "hora": ahora.strftime("%H:%M"),
        "cancha": destino,
        "esCancha": es_cancha,
        "cliente": _limpiar_texto(payload.get("cliente"), 80) or destino,
        "items": items,
        "notas": _limpiar_texto(payload.get("notas"), 300) or None,
        "estado": "nuevo",
        "origen": "celular",
        "total": sum(i["precio"] * i["cantidad"] for i in items),
        "historial": [{"estado": "nuevo", "fecha": marca}],
    }
    if not pedido["notas"]:
        pedido.pop("notas")
    await run_in_threadpool(storage.agregar_pedido, pedido)
    await _avisar("pedido_nuevo")
    return {"ok": True, "pedido": pedido}


@app.get("/api/pedidos/{pedido_id}")
async def estado_pedido(pedido_id: str) -> Dict[str, Any]:
    """Estado de un pedido (el celular lo consulta para mostrar «preparando / en camino / entregado»)."""
    pedido = next((p for p in (_estado().get("pedidos") or []) if p.get("id") == pedido_id), None)
    if not pedido:
        _error("Pedido no encontrado.", 404)
    return {"id": pedido["id"], "codigo": pedido.get("codigo", ""), "estado": pedido.get("estado", "nuevo"), "cobrado": bool(pedido.get("cobrado"))}


# ===========================================================================
# CANJES DESDE EL PORTAL DEL JUGADOR (página pública, como los pedidos)
# ===========================================================================
@app.post("/api/canjes")
async def crear_canje_portal(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Alta de un canje pedido desde la página pública del jugador.

    Valida jugador, recompensa y saldo de puntos; el canje arranca en
    «pendiente» para que el mostrador lo vea igual que un pedido nuevo.
    """
    estado = _estado()
    jugador_id = str(payload.get("jugadorId") or "")
    jugador = next((j for j in (estado.get("jugadores_catalogo") or []) if j.get("id") == jugador_id), None)
    if not jugador:
        _error("Jugador no encontrado.")
    pin_esperado = str(jugador.get("pin") or "1234")
    if str(payload.get("pin") or "") != pin_esperado:
        _error("PIN incorrecto.")
    cfg = estado.get("canjes_config") or {}
    recompensa_id = str(payload.get("recompensaId") or "")
    recompensa = next((r for r in (cfg.get("catalogo") or []) if r.get("id") == recompensa_id and r.get("activo", True) is not False), None)
    if not recompensa:
        _error("Recompensa no válida.")
    puntos_por_partido = int(cfg.get("puntosPorPartido") or 10)
    puntos_por_victoria = int(cfg.get("puntosPorVictoria") or 25)
    por_jugar = 0
    for torneo in estado.get("torneos") or []:
        parejas = {p.get("id"): p for p in (torneo.get("parejas") or [])}
        for partido in (torneo.get("partidos") or []):
            if partido.get("estado") != "finalizado":
                continue
            pa = parejas.get(partido.get("pareja_a"))
            pb = parejas.get(partido.get("pareja_b"))
            if not pa or not pb:
                continue
            gano_a = partido.get("ganador") == partido.get("pareja_a")
            nombres_a = [pa.get("jugador1"), pa.get("jugador2")]
            nombres_b = [pb.get("jugador1"), pb.get("jugador2")]
            nom_jugador = f"{jugador.get('nombre', '')} {jugador.get('apellido', '') or ''}".strip().lower()
            esta_a = any(str(n or "").strip().lower() == nom_jugador for n in nombres_a)
            esta_b = any(str(n or "").strip().lower() == nom_jugador for n in nombres_b)
            if esta_a or esta_b:
                por_jugar += puntos_por_partido
                if (esta_a and gano_a) or (esta_b and not gano_a):
                    por_jugar += puntos_por_victoria
    manuales = sum(int(c.get("puntos") or 0) for c in (cfg.get("cargas") or []) if c.get("jugadorId") == jugador_id)
    canjeado = sum(int(c.get("costo") or 0) for c in (cfg.get("canjes") or []) if c.get("jugadorId") == jugador_id and c.get("estado") != "cancelado")
    disponible = max(0, por_jugar + manuales - canjeado)
    costo = int(recompensa.get("costo") or 0)
    if disponible < costo:
        _error("Saldo de puntos insuficiente.")
    ahora = datetime.now()
    canje = {
        "id": f"canje_{int(ahora.timestamp() * 1000)}",
        "jugadorId": jugador_id,
        "recompensaId": recompensa.get("id"),
        "nombre": f"{recompensa.get('nombre', '')} (pedido desde el Portal)",
        "costo": costo,
        "fecha": ahora.isoformat(timespec="seconds"),
        "estado": "pendiente",
    }
    await run_in_threadpool(storage.agregar_canje, canje)
    await _avisar("canje_nuevo")
    return {"ok": True, "canje": canje}


# ===========================================================================
# CLUB (IDENTIDAD, LOGO, TÍTULO Y URL GLOBAL DEL TANTEADOR)
# ===========================================================================
@app.get("/api/club")
async def get_club() -> Dict[str, Any]:
    return _estado()["club"]


@app.put("/api/club")
async def put_club(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    club = {**state["club"], **{k: v for k, v in payload.items() if k in ("nombre", "ciudad", "logo", "titulo", "subtitulo", "tanteador_url")}}
    if "carnet_design" in payload and isinstance(payload.get("carnet_design"), dict):
        club["carnet_design"] = {**(state["club"].get("carnet_design") or {}), **payload["carnet_design"]}
    state["club"] = club
    if "tanteador_url" in payload:
        # La URL del tanteador es global: se replica en todos los torneos.
        for torneo in state.get("torneos", []):
            torneo.setdefault("configuracion", {})["tanteador_url"] = club["tanteador_url"]
    _guardar(state)
    await _avisar("config_club_actualizada")
    return club


# ===========================================================================
# TORNEOS
# ===========================================================================
@app.get("/api/torneos")
async def get_torneos() -> List[Dict[str, Any]]:
    return _estado()["torneos"]


@app.post("/api/torneos")
async def crear_torneo(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    nombre = str(payload.get("nombre") or "").strip()
    if not nombre:
        _error("El nombre del torneo es obligatorio.")
    state = _estado()
    formato = payload.get("formato") if payload.get("formato") in ("liga", "zonas", "eliminatoria", "zonas_eliminatoria", "interclub", "americano") else "liga"
    torneo = {
        "id": logic.uid("torneo"),
        "nombre": nombre,
        "activo": len(state["torneos"]) == 0,
        "formato": formato,
        "zonas": [],
        "bracket": None,
        "configuracion": {
            "sistema_puntos": "3_0",
            "mostrar_fotos": True,
            "mostrar_fotos_encuentro": True,
            "modo_visor": "rotacion",
            "segundos_diapositiva": state["visor_config"].get("segundos", 6),
            "colores": {"primario": "#1e3a8a", "secundario": "#fbbf24"},
            "sponsors": [],
            "byes_modo": "cabezas_serie",
            "tercer_puesto": False,
            "tanteador_url": state["club"].get("tanteador_url", "http://localhost:8000"),
        },
        "logo": None,
        "jugadores": [],
        "parejas": [],
        "partidos": [],
        "fotos_encuentro": [],
        "amistosos": [],
    }
    state["torneos"].append(torneo)
    _guardar(state)
    await _avisar("torneo_creado")
    return torneo


@app.delete("/api/torneos/{torneo_id}")
async def eliminar_torneo(torneo_id: str) -> Dict[str, Any]:
    state = _estado()
    _torneo(state, torneo_id)
    state["torneos"] = [t for t in state["torneos"] if t.get("id") != torneo_id]
    if state["torneos"] and not any(t.get("activo") for t in state["torneos"]):
        state["torneos"][0]["activo"] = True
    _guardar(state)
    await _avisar("torneo_eliminado")
    return {"ok": True}


@app.post("/api/torneos/{torneo_id}/activar")
async def activar_torneo(torneo_id: str) -> Dict[str, Any]:
    state = _estado()
    _torneo(state, torneo_id)
    for torneo in state["torneos"]:
        torneo["activo"] = torneo.get("id") == torneo_id
    _guardar(state)
    await _avisar("torneo_activado")
    return {"ok": True}


@app.put("/api/torneos/{torneo_id}/configuracion")
async def configurar_torneo(torneo_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    torneo = _torneo(state, torneo_id)
    torneo["configuracion"] = {**torneo.get("configuracion", {}), **payload}
    if "tanteador_url" in payload:
        state["club"]["tanteador_url"] = payload["tanteador_url"]
        for otro in state["torneos"]:
            otro.setdefault("configuracion", {})["tanteador_url"] = payload["tanteador_url"]
    _guardar(state)
    await _avisar("configuracion_actualizada")
    return torneo["configuracion"]


# ===========================================================================
# JUGADORES (CATÁLOGO GLOBAL)
# ===========================================================================
def _validar_jugador(payload: Dict[str, Any], catalogo: List[Dict[str, Any]], jugador_id: Optional[str] = None) -> None:
    if not str(payload.get("nombre") or "").strip():
        _error("El nombre es obligatorio.")
    if not str(payload.get("apellido") or "").strip():
        _error("El apellido es obligatorio.")
    completo = f"{payload.get('nombre', '').strip()} {payload.get('apellido', '').strip()}".lower()
    for jugador in catalogo:
        if jugador.get("id") != jugador_id and logic.nombre_completo(jugador).lower() == completo:
            _error("Ya existe un jugador con ese nombre y apellido.")


@app.get("/api/jugadores")
async def get_jugadores(
    categoria: Optional[str] = None,
    genero: Optional[str] = None,
    q: Optional[str] = Query(default=None),
) -> List[Dict[str, Any]]:
    catalogo = _estado()["jugadores_catalogo"]
    resultado = catalogo
    if categoria:
        resultado = [j for j in resultado if j.get("categoria") == categoria]
    if genero:
        resultado = [j for j in resultado if j.get("genero") == genero]
    if q:
        texto = logic.normalizar_texto(q)
        resultado = [j for j in resultado if texto in logic.normalizar_texto(f"{logic.nombre_completo(j)} {j.get('apodo', '')} {j.get('telefono', '')}")]
    return resultado


@app.post("/api/jugadores")
async def crear_jugador(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    _validar_jugador(payload, state["jugadores_catalogo"])
    jugador = storage.normalizar_jugador({**payload, "id": payload.get("id") or logic.uid("jug")})
    state["jugadores_catalogo"].append(jugador)
    guardado = _guardar(state)
    jugador = next(j for j in guardado["jugadores_catalogo"] if j["id"] == jugador["id"])
    await _avisar("jugador_creado")
    return jugador


@app.put("/api/jugadores/{jugador_id}")
async def editar_jugador(jugador_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    actual = _buscar(state["jugadores_catalogo"], jugador_id, "Jugador")
    fusionado = {**actual, **payload, "id": jugador_id}
    _validar_jugador(fusionado, state["jugadores_catalogo"], jugador_id)
    jugador = storage.normalizar_jugador(fusionado)
    state["jugadores_catalogo"] = [jugador if j.get("id") == jugador_id else j for j in state["jugadores_catalogo"]]
    claves_viejas = [c for c in (actual.get("nombre"), logic.nombre_completo(actual), actual.get("apodo")) if c]
    for torneo in state["torneos"]:
        torneo["jugadores"] = [jugador if j.get("id") == jugador_id else j for j in torneo.get("jugadores", [])]
        if actual.get("nombre") != jugador.get("nombre"):
            for pareja in torneo.get("parejas", []):
                if pareja.get("jugador1") in claves_viejas:
                    pareja["jugador1"] = jugador["nombre"]
                if pareja.get("jugador2") in claves_viejas:
                    pareja["jugador2"] = jugador["nombre"]
                pareja["nombre"] = f"{pareja.get('jugador1', '')} / {pareja.get('jugador2', '')}"
    guardado = _guardar(state)
    jugador = next(j for j in guardado["jugadores_catalogo"] if j["id"] == jugador_id)
    await _avisar("jugador_actualizado")
    return jugador


@app.delete("/api/jugadores/{jugador_id}")
async def eliminar_jugador(jugador_id: str) -> Dict[str, Any]:
    state = _estado()
    _buscar(state["jugadores_catalogo"], jugador_id, "Jugador")
    state["jugadores_catalogo"] = [j for j in state["jugadores_catalogo"] if j.get("id") != jugador_id]
    for torneo in state["torneos"]:
        torneo["jugadores"] = [j for j in torneo.get("jugadores", []) if j.get("id") != jugador_id]
    _guardar(state)
    await _avisar("jugador_eliminado")
    return {"ok": True}


# ===========================================================================
# RANKING POR CATEGORÍA Y ASCENSOS / DESCENSOS
# ===========================================================================
@app.get("/api/ranking/movimientos/sugeridos")
async def get_movimientos_sugeridos() -> Dict[str, Any]:
    state = _estado()
    return {"movimientos": logic.movimientos_sugeridos(state)}


@app.get("/api/ranking/jugador/{jugador_id}/explicacion")
async def explicar_ranking(jugador_id: str) -> Dict[str, Any]:
    state = _estado()
    jugador = _buscar(state["jugadores_catalogo"], jugador_id, "Jugador")
    categoria = jugador.get("categoria")
    fila = next((f for f in logic.ranking_categoria(state, categoria, jugador.get("genero") or "Dama") if f["jugador"].get("id") == jugador_id), None)
    ajustes = sorted([a for a in state["ajustes_ranking"] if a.get("jugadorId") == jugador_id], key=lambda a: a.get("fecha", ""), reverse=True)
    return {
        "jugador": jugador,
        "puntosBase": (fila or {}).get("puntosBase", 0),
        "puntosAjustes": (fila or {}).get("puntosAjustes", 0),
        "puntos": (fila or {}).get("puntos", 0),
        "ajustes": ajustes,
        "formula": "100 pts por partido ganado + 10 por jugar + 25 por set de diferencia + 2 por game de diferencia.",
    }


@app.post("/api/ranking/ajustes")
async def crear_ajuste(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    jugador = _buscar(state["jugadores_catalogo"], str(payload.get("jugadorId") or ""), "Jugador")
    try:
        puntos = int(payload.get("puntos"))
    except (TypeError, ValueError):
        _error("Ingresá puntos distintos de cero. Usá negativos para restar.")
        raise AssertionError
    if puntos == 0:
        _error("Ingresá puntos distintos de cero. Usá negativos para restar.")
    motivo = str(payload.get("motivo") or "").strip()
    if not motivo:
        _error("El motivo es obligatorio para que la explicación quede registrada.")
    ajuste = {"id": logic.uid("ajuste"), "jugadorId": jugador["id"], "puntos": puntos, "motivo": motivo, "fecha": payload.get("fecha") or logic.ahora_iso()}
    state["ajustes_ranking"].append(ajuste)
    _guardar(state)
    await _avisar("ranking_actualizado")
    return ajuste


@app.delete("/api/ranking/ajustes/{ajuste_id}")
async def eliminar_ajuste(ajuste_id: str) -> Dict[str, Any]:
    state = _estado()
    _buscar(state["ajustes_ranking"], ajuste_id, "Ajuste")
    state["ajustes_ranking"] = [a for a in state["ajustes_ranking"] if a.get("id") != ajuste_id]
    _guardar(state)
    await _avisar("ranking_actualizado")
    return {"ok": True}


@app.post("/api/ranking/aplicar")
async def aplicar_ranking(payload: Dict[str, Any] = Body(default={})) -> Dict[str, Any]:
    state = _estado()
    movimientos = payload.get("movimientos") or logic.movimientos_sugeridos(state)
    if not movimientos:
        return {"ok": True, "aplicados": 0, "estado": state}
    nuevo = logic.aplicar_movimientos(state, movimientos, payload.get("motivo"))
    _guardar(nuevo)
    await _avisar("ranking_aplicado")
    return {"ok": True, "aplicados": len(movimientos), "estado": nuevo}


@app.get("/api/ranking/{categoria}")
async def get_ranking(categoria: str) -> Dict[str, Any]:
    if categoria not in logic.CATEGORIAS:
        _error("Categoría inválida. Usá 8va, 7ma, 6ta, 5ta, 4ta, 3ra, 2da o 1ra.")
    state = _estado()
    filas = logic.ranking_categoria(state, categoria)
    return {"categoria": categoria, "filas": filas, "minPartidos": logic.MIN_PARTIDOS_RANKING}


# ===========================================================================
# PARTIDOS (CON SINCRONIZACIÓN AUTOMÁTICA CON EL TANTEADOR)
# ===========================================================================
@app.put("/api/torneos/{torneo_id}/partidos/{partido_id}")
async def actualizar_partido(torneo_id: str, partido_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    torneo = _torneo(state, torneo_id)
    anterior = deepcopy(_partido(torneo, partido_id))
    fusionado = {**anterior, **payload, "id": partido_id}
    error = logic.validar_resultado(fusionado)
    if error:
        _error(error)
    guardado = logic.guardar_partido(torneo, fusionado)

    sync_resultado = None
    if tanteador_client.debe_sincronizar(anterior, guardado):
        sync_resultado = await run_in_threadpool(_sincronizar_con_reset, state, torneo, anterior, guardado)
        _aplicar_sync(state, torneo, guardado, sync_resultado)
    _guardar(state)
    await _avisar("partido_actualizado")
    return {"partido": guardado, "tanteador": sync_resultado}


@app.post("/api/torneos/{torneo_id}/partidos/{partido_id}/en-juego")
async def partido_en_juego(torneo_id: str, partido_id: str) -> Dict[str, Any]:
    state = _estado()
    torneo = _torneo(state, torneo_id)
    anterior = deepcopy(_partido(torneo, partido_id))
    guardado = logic.guardar_partido(torneo, {**anterior, "estado": "en_juego"})
    sync = await run_in_threadpool(_sincronizar_con_reset, state, torneo, anterior, guardado)
    _aplicar_sync(state, torneo, guardado, sync)
    _guardar(state)
    await _avisar("partido_en_juego")
    return {"partido": guardado, "tanteador": sync}


@app.post("/api/torneos/{torneo_id}/partidos/{partido_id}/invertir")
async def invertir_partido(torneo_id: str, partido_id: str) -> Dict[str, Any]:
    state = _estado()
    torneo = _torneo(state, torneo_id)
    anterior = deepcopy(_partido(torneo, partido_id))
    guardado = logic.guardar_partido(torneo, {**anterior, "invertir_tanteador": not anterior.get("invertir_tanteador")})
    sync = None
    if guardado.get("estado") == "en_juego":
        sync = await run_in_threadpool(tanteador_client.sincronizar_partido, state, torneo, guardado)
        _aplicar_sync(state, torneo, guardado, sync)
    _guardar(state)
    await _avisar("partido_actualizado")
    return {"partido": guardado, "tanteador": sync}


@app.post("/api/torneos/{torneo_id}/partidos/{partido_id}/auto")
async def partido_auto(torneo_id: str, partido_id: str) -> Dict[str, Any]:
    """Carga el resultado final desde el tanteador (`Auto`)."""
    state = _estado()
    torneo = _torneo(state, torneo_id)
    partido = _partido(torneo, partido_id)
    lectura = await run_in_threadpool(tanteador_client.leer_resultado, state, partido.get("cancha"), bool(partido.get("invertir_tanteador")))
    if not lectura.get("ok"):
        _error(lectura.get("mensaje", "No se pudo leer el tanteador."))
        raise AssertionError
    sets = lectura["sets"]
    sets_a = sum(1 for s in sets if s["games_a"] > s["games_b"])
    sets_b = sum(1 for s in sets if s["games_b"] > s["games_a"])
    if sets_a == sets_b:
        _error("El tanteador tiene sets empatados, todavía no hay ganador.")
    necesario = int(partido.get("mejor_de") or 1) // 2 + 1
    if max(sets_a, sets_b) < necesario:
        _error(f"El tanteador tiene {max(sets_a, sets_b)} set(s), pero el partido es al mejor de {partido.get('mejor_de')} (necesita {necesario}).")
    guardado = logic.guardar_partido(torneo, {**partido, "sets": sets, "estado": "finalizado"})
    guardado["tanteador_estado"] = "enviado"
    guardado["tanteador_mensaje"] = f"Resultado importado del tanteador (Cancha {lectura.get('court')})."
    _guardar(state)
    await _avisar("partido_finalizado")
    resumen = ", ".join(f"{s['games_a']}-{s['games_b']}" for s in sets)
    return {"partido": guardado, "sets": sets, "resumen": resumen, "matchOver": lectura.get("matchOver"), "court": lectura.get("court")}


@app.post("/api/torneos/{torneo_id}/partidos/{partido_id}/reset")
async def partido_reset(torneo_id: str, partido_id: str) -> Dict[str, Any]:
    state = _estado()
    torneo = _torneo(state, torneo_id)
    partido = _partido(torneo, partido_id)
    res = await run_in_threadpool(tanteador_client.reiniciar, state, partido.get("cancha"))
    if not res.get("ok"):
        _error(res.get("mensaje", "No se pudo reiniciar el tanteador."))
    return res


# ===========================================================================
# DESAFÍOS
# ===========================================================================
def _nombre_jugador(state: Dict[str, Any], jugador_id: str) -> str:
    jugador = next((j for j in state["jugadores_catalogo"] if j.get("id") == jugador_id), None)
    return logic.nombre_completo(jugador) if jugador else jugador_id or ""


def _desafio(state: Dict[str, Any], desafio_id: str) -> Dict[str, Any]:
    return _buscar(state.get("desafios", []), desafio_id, "Desafío")


@app.get("/api/desafios")
async def get_desafios(estado: Optional[str] = None) -> List[Dict[str, Any]]:
    desafios = _estado().get("desafios", [])
    if estado:
        desafios = [d for d in desafios if d.get("estado") == estado]
    return sorted(desafios, key=lambda d: (d.get("fecha", ""), d.get("hora", "")), reverse=True)


@app.post("/api/desafios")
async def crear_desafio(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    pareja_a = str(payload.get("parejaA") or "").strip()
    pareja_b = str(payload.get("parejaB") or "").strip()
    jugadores_a = list(payload.get("jugadoresA") or [])
    jugadores_b = list(payload.get("jugadoresB") or [])
    pareja_a_id = payload.get("parejaAId")
    pareja_b_id = payload.get("parejaBId")
    parejas_globales: List[Dict[str, Any]] = []
    for torneo in state["torneos"]:
        for pareja in torneo.get("parejas", []):
            parejas_globales.append(pareja)
    if pareja_a_id:
        pareja = next((p for p in parejas_globales if p.get("id") == pareja_a_id), None)
        if not pareja:
            _error("No se encontró la pareja A.")
        pareja_a = pareja.get("nombre") or f"{pareja.get('jugador1')} / {pareja.get('jugador2')}"
        jugadores_a = [pareja.get("jugador1", ""), pareja.get("jugador2", "")]
    if pareja_b_id:
        pareja = next((p for p in parejas_globales if p.get("id") == pareja_b_id), None)
        if not pareja:
            _error("No se encontró la pareja B.")
        pareja_b = pareja.get("nombre") or f"{pareja.get('jugador1')} / {pareja.get('jugador2')}"
        jugadores_b = [pareja.get("jugador1", ""), pareja.get("jugador2", "")]
    if jugadores_a and not pareja_a:
        pareja_a = " / ".join(jugadores_a)
    if jugadores_b and not pareja_b:
        pareja_b = " / ".join(jugadores_b)
    if not pareja_a or not pareja_b:
        _error("Elegí las dos parejas del desafío.")
    if pareja_a == pareja_b:
        _error("Las dos parejas no pueden ser la misma.")

    desafio = {
        "id": payload.get("id") or logic.uid("desafio"),
        "fecha": payload.get("fecha") or logic.hoy_iso(),
        "hora": payload.get("hora") or "18:00",
        "cancha": payload.get("cancha") or "Cancha 1",
        "nivel": payload.get("nivel") or "Libre",
        "modo": payload.get("modo") or "parejas",
        "parejaA": pareja_a,
        "parejaB": pareja_b,
        "jugadoresA": jugadores_a,
        "jugadoresB": jugadores_b,
        "estado": payload.get("estado") or "programado",
        "sets": list(payload.get("sets") or []),
        "ganador": None,
        "mostrarTV": bool(payload.get("mostrarTV")),
        "invertido": bool(payload.get("invertido")),
        "tanteadorEstado": "sin-enviar",
        "tanteadorMensaje": "",
        "ultimoEnvio": None,
        "notas": payload.get("notas") or "",
    }
    envio = await run_in_threadpool(tanteador_client.enviar_desafio, state, desafio)
    desafio["tanteadorEstado"] = envio.get("estado")
    desafio["tanteadorMensaje"] = envio.get("mensaje")
    desafio["ultimoEnvio"] = logic.ahora_iso()
    state.setdefault("desafios", []).insert(0, desafio)
    _guardar(state)
    await _avisar("desafio_creado")
    return desafio


@app.put("/api/desafios/{desafio_id}")
async def editar_desafio(desafio_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    actual = _desafio(state, desafio_id)
    actualizado = {**actual, **payload, "id": desafio_id}
    if not actualizado.get("fecha") or not actualizado.get("hora"):
        _error("La fecha y la hora son obligatorias.")
    state["desafios"] = [actualizado if d.get("id") == desafio_id else d for d in state["desafios"]]
    _guardar(state)
    await _avisar("desafio_actualizado")
    return actualizado


@app.delete("/api/desafios/{desafio_id}")
async def eliminar_desafio(desafio_id: str) -> Dict[str, Any]:
    state = _estado()
    _desafio(state, desafio_id)
    state["desafios"] = [d for d in state["desafios"] if d.get("id") != desafio_id]
    _guardar(state)
    await _avisar("desafio_eliminado")
    return {"ok": True}


@app.post("/api/desafios/{desafio_id}/iniciar")
async def iniciar_desafio(desafio_id: str) -> Dict[str, Any]:
    state = _estado()
    desafio = _desafio(state, desafio_id)
    # Al iniciar el desafío, el tanteador de la cancha se reinicia a 0 automáticamente.
    reset = await run_in_threadpool(tanteador_client.reiniciar, state, desafio.get("cancha"))
    envio = await run_in_threadpool(tanteador_client.enviar_desafio, state, desafio)
    desafio.update({
        "estado": "en_juego",
        "tanteadorEstado": envio.get("estado"),
        "tanteadorMensaje": f"{'Marcador reiniciado a 0. ' if reset.get('ok') else ''}{envio.get('mensaje', '')}",
        "ultimoEnvio": logic.ahora_iso(),
    })
    _guardar(state)
    await _avisar("desafio_en_juego")
    return desafio


@app.post("/api/desafios/{desafio_id}/invertir")
async def invertir_desafio(desafio_id: str) -> Dict[str, Any]:
    state = _estado()
    desafio = _desafio(state, desafio_id)
    desafio["invertido"] = not bool(desafio.get("invertido"))
    envio = await run_in_threadpool(tanteador_client.enviar_desafio, state, desafio)
    desafio.update({"tanteadorEstado": envio.get("estado"), "tanteadorMensaje": envio.get("mensaje"), "ultimoEnvio": logic.ahora_iso()})
    _guardar(state)
    await _avisar("desafio_actualizado")
    return desafio


@app.post("/api/desafios/{desafio_id}/resultado")
async def resultado_desafio(desafio_id: str, payload: Dict[str, Any] = Body(default={})) -> Dict[str, Any]:
    state = _estado()
    desafio = _desafio(state, desafio_id)
    sets = payload.get("sets")
    if sets is None:
        resumen = str(payload.get("resumen") or "")
        sets = []
        for indice, parte in enumerate([x.strip() for x in resumen.replace(";", ",").split(",") if x.strip()], start=1):
            try:
                a, b = [int(x) for x in parte.replace("–", "-").split("-")]
            except ValueError:
                _error(f"El set '{parte}' no tiene el formato 6-4.")
                raise AssertionError
            sets.append({"set": indice, "games_a": a, "games_b": b})
    limpios = [{"set": i, "games_a": int(s["games_a"]), "games_b": int(s["games_b"])} for i, s in enumerate(sets, start=1) if s.get("games_a") != s.get("games_b")]
    if not limpios:
        _error("Cargá al menos un set válido y sin empate para finalizar.")
    sets_a = sum(1 for s in limpios if s["games_a"] > s["games_b"])
    sets_b = sum(1 for s in limpios if s["games_b"] > s["games_a"])
    if sets_a == sets_b:
        _error("El resultado está empatado. Cargá el set decisivo para finalizar.")
    desafio.update({
        "sets": limpios,
        "ganador": desafio["parejaA"] if sets_a > sets_b else desafio["parejaB"],
        "estado": "finalizado",
        "mostrarTV": False,
        "tanteadorMensaje": "Marcador final guardado. La cancha quedó liberada.",
    })
    _guardar(state)
    await _avisar("desafio_finalizado")
    return desafio


@app.post("/api/desafios/{desafio_id}/auto")
async def auto_desafio(desafio_id: str) -> Dict[str, Any]:
    state = _estado()
    desafio = _desafio(state, desafio_id)
    lectura = await run_in_threadpool(tanteador_client.leer_resultado, state, desafio.get("cancha"), bool(desafio.get("invertido")))
    if not lectura.get("ok"):
        _error(lectura.get("mensaje", "No se pudo leer el tanteador."))
        raise AssertionError
    sets = lectura["sets"]
    sets_a = sum(1 for s in sets if s["games_a"] > s["games_b"])
    sets_b = sum(1 for s in sets if s["games_b"] > s["games_a"])
    if sets_a == sets_b:
        _error("El tanteador tiene sets empatados, todavía no hay ganador.")
    resumen = ", ".join(f"{s['games_a']}-{s['games_b']}" for s in sets)
    desafio.update({
        "sets": sets,
        "ganador": desafio["parejaA"] if sets_a > sets_b else desafio["parejaB"],
        "estado": "finalizado",
        "mostrarTV": False,
        "tanteadorMensaje": f"Resultado importado del tanteador (Cancha {lectura.get('court')}): {resumen}.",
    })
    _guardar(state)
    await _avisar("desafio_finalizado")
    return {"desafio": desafio, "sets": sets, "resumen": resumen, "court": lectura.get("court")}


@app.post("/api/desafios/{desafio_id}/reset")
async def reset_desafio(desafio_id: str) -> Dict[str, Any]:
    state = _estado()
    desafio = _desafio(state, desafio_id)
    res = await run_in_threadpool(tanteador_client.reiniciar, state, desafio.get("cancha"))
    if not res.get("ok"):
        _error(res.get("mensaje", "No se pudo reiniciar el tanteador."))
    return res


@app.put("/api/desafios/{desafio_id}/tv")
async def desafio_tv(desafio_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    desafio = _desafio(state, desafio_id)
    desafio["mostrarTV"] = bool(payload.get("mostrarTV"))
    _guardar(state)
    await _avisar("desafio_tv")
    return desafio


# ===========================================================================
# TANTEADOR (ENDPOINTS DIRECTOS)
# ===========================================================================
@app.post("/api/tanteador/sync")
async def tanteador_sync(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    torneo = _torneo(state, str(payload.get("torneoId") or ""))
    partido = _partido(torneo, str(payload.get("partidoId") or ""))
    sync = await run_in_threadpool(tanteador_client.sincronizar_partido, state, torneo, partido)
    _aplicar_sync(state, torneo, partido, sync)
    _guardar(state)
    return sync


@app.get("/api/tanteador/state")
async def tanteador_state(court: int = Query(..., ge=1, le=10)) -> JSONResponse:
    base = tanteador_client.url_tanteador(_estado())
    status, cuerpo = await run_in_threadpool(tanteador_client._pedir, f"{base}/api/state?court={court}")
    if status is None:
        return JSONResponse(status_code=502, content={"error": f"No se pudo contactar {base}/api/state?court={court}."})
    return JSONResponse(status_code=status, content=cuerpo)


@app.post("/api/tanteador/reset")
async def tanteador_reset(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    res = await run_in_threadpool(tanteador_client.reiniciar, _estado(), payload.get("court"))
    if not res.get("ok"):
        _error(res.get("mensaje", "No se pudo reiniciar el tanteador."))
    return res


# ===========================================================================
# PRODUCTOS, GRUPOS Y CUENTA CORRIENTE
# ===========================================================================
@app.get("/api/productos")
async def get_productos() -> List[Dict[str, Any]]:
    return _estado()["productos"]


@app.post("/api/productos")
async def crear_producto(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    nombre = str(payload.get("nombre") or "").strip()
    if not nombre:
        _error("El producto necesita un nombre.")
    try:
        precio = int(payload.get("precio"))
    except (TypeError, ValueError):
        _error("El precio tiene que ser un número mayor o igual a 0.")
        raise AssertionError
    if precio < 0:
        _error("El precio tiene que ser mayor o igual a 0.")
    producto = {"id": payload.get("id") or logic.uid("prod"), "nombre": nombre, "precio": precio}
    state["productos"].append(producto)
    _guardar(state)
    await _avisar("producto_creado")
    return producto


@app.put("/api/productos/{producto_id}")
async def editar_producto(producto_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    producto = _buscar(state["productos"], producto_id, "Producto")
    nombre = str(payload.get("nombre") or producto.get("nombre") or "").strip()
    if not nombre:
        _error("El producto necesita un nombre.")
    try:
        precio = int(payload.get("precio", producto.get("precio", 0)))
    except (TypeError, ValueError):
        _error("El precio tiene que ser un número mayor o igual a 0.")
        raise AssertionError
    if precio < 0:
        _error("El precio tiene que ser mayor o igual a 0.")
    actualizado = {**producto, "nombre": nombre, "precio": precio}
    state["productos"] = [actualizado if p.get("id") == producto_id else p for p in state["productos"]]
    _guardar(state)
    await _avisar("producto_actualizado")
    return actualizado


@app.delete("/api/productos/{producto_id}")
async def eliminar_producto(producto_id: str) -> Dict[str, Any]:
    state = _estado()
    _buscar(state["productos"], producto_id, "Producto")
    state["productos"] = [p for p in state["productos"] if p.get("id") != producto_id]
    _guardar(state)
    await _avisar("producto_eliminado")
    return {"ok": True}


@app.get("/api/grupos")
async def get_grupos() -> List[Dict[str, Any]]:
    state = _estado()
    resultado = []
    for grupo in state.get("grupos", []):
        resultado.append({
            **grupo,
            "saldoPendiente": logic.saldo_grupo(state, grupo.get("id", "")),
            "totalCargado": logic.total_cargado_grupo(state, grupo.get("id", "")),
            "totalPagado": logic.total_pagado_grupo(state, grupo.get("id", "")),
        })
    return resultado


@app.post("/api/grupos")
async def crear_grupo(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    nombre = str(payload.get("nombre") or "").strip()
    if not nombre:
        _error("El nombre del grupo es obligatorio.")
    grupo = {"id": payload.get("id") or logic.uid("grupo"), "nombre": nombre, "miembros": list(payload.get("miembros") or []), "creado": logic.ahora_iso()}
    state["grupos"].append(grupo)
    _guardar(state)
    await _avisar("grupo_creado")
    return grupo


@app.put("/api/grupos/{grupo_id}")
async def editar_grupo(grupo_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    grupo = _buscar(state["grupos"], grupo_id, "Grupo")
    if "nombre" in payload and not str(payload["nombre"]).strip():
        _error("El nombre del grupo es obligatorio.")
    actualizado = {**grupo, **{k: v for k, v in payload.items() if k in ("nombre", "miembros")}, "id": grupo_id}
    actualizado["nombre"] = str(actualizado.get("nombre", "")).strip()
    state["grupos"] = [actualizado if g.get("id") == grupo_id else g for g in state["grupos"]]
    _guardar(state)
    await _avisar("grupo_actualizado")
    return actualizado


@app.delete("/api/grupos/{grupo_id}")
async def eliminar_grupo(grupo_id: str) -> Dict[str, Any]:
    state = _estado()
    _buscar(state["grupos"], grupo_id, "Grupo")
    state["grupos"] = [g for g in state["grupos"] if g.get("id") != grupo_id]
    state["movimientos_grupos"] = [m for m in state["movimientos_grupos"] if m.get("grupoId") != grupo_id]
    _guardar(state)
    await _avisar("grupo_eliminado")
    return {"ok": True}


@app.post("/api/grupos/{grupo_id}/miembros")
async def agregar_miembro(grupo_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    grupo = _buscar(state["grupos"], grupo_id, "Grupo")
    jugador = _buscar(state["jugadores_catalogo"], str(payload.get("jugadorId") or ""), "Jugador")
    if jugador["id"] not in grupo["miembros"]:
        grupo["miembros"].append(jugador["id"])
    _guardar(state)
    await _avisar("grupo_actualizado")
    return grupo


@app.get("/api/grupos/{grupo_id}/cuenta")
async def cuenta_grupo(grupo_id: str) -> Dict[str, Any]:
    """Estado de cuenta: saldo grupal, desglose por jugador e historial."""
    state = _estado()
    grupo = _buscar(state["grupos"], grupo_id, "Grupo")
    movimientos = logic.movimientos_grupo(state, grupo_id)
    desglose = []
    for jugador_id in grupo.get("miembros", []):
        jugador = next((j for j in state["jugadores_catalogo"] if j.get("id") == jugador_id), None)
        propios = [m for m in movimientos if m.get("jugadorId") == jugador_id]
        desglose.append({
            "jugadorId": jugador_id,
            "nombre": logic.nombre_completo(jugador) if jugador else jugador_id,
            "cargado": sum(int(m.get("total") or 0) for m in propios),
            "pagado": sum(logic.pagos_de(m) for m in propios),
            "saldo": logic.saldo_jugador(state, grupo_id, jugador_id),
        })
    desglose.sort(key=lambda d: d["saldo"], reverse=True)
    return {
        "grupo": grupo,
        "saldoTotal": logic.saldo_grupo(state, grupo_id),
        "totalCargado": logic.total_cargado_grupo(state, grupo_id),
        "totalPagado": logic.total_pagado_grupo(state, grupo_id),
        "porJugador": desglose,
        "movimientos": movimientos,
    }


@app.post("/api/grupos/{grupo_id}/movimientos")
async def crear_movimiento(grupo_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    grupo = _buscar(state["grupos"], grupo_id, "Grupo")
    jugador_id = str(payload.get("jugadorId") or "")
    if jugador_id not in grupo.get("miembros", []):
        _error("El jugador no pertenece a este grupo.")
    try:
        cantidad = int(payload.get("cantidad") or 1)
        precio = int(payload.get("precioUnitario") or 0)
        entrega = int(payload.get("entrega") or 0)
    except (TypeError, ValueError):
        _error("Cantidad, precio y entrega deben ser números enteros.")
        raise AssertionError
    if cantidad < 1:
        _error("La cantidad tiene que ser al menos 1.")
    if precio < 0:
        _error("El precio unitario no puede ser negativo.")
    producto = next((p for p in state["productos"] if p.get("id") == payload.get("productoId")), None)
    concepto = str(payload.get("concepto") or (producto or {}).get("nombre") or "").strip()
    if not concepto:
        _error("Elegí un producto del catálogo o escribí un concepto nuevo.")
    total = cantidad * precio
    if payload.get("estado") == "pagado":
        entrega = total
    if entrega < 0 or entrega > total:
        _error("La entrega no puede superar el total del pedido.")
    pagos = [{"id": logic.uid("pago"), "fecha": payload.get("fecha") or logic.hoy_iso(), "monto": entrega, "metodo": "Entrega", "nota": "Entrega inicial registrada al cargar el pedido."}] if entrega > 0 else []
    movimiento = logic.normalizar_movimiento({
        "id": logic.uid("mov"),
        "grupoId": grupo_id,
        "jugadorId": jugador_id,
        "fecha": payload.get("fecha") or logic.hoy_iso(),
        "concepto": concepto,
        "productoId": (producto or {}).get("id"),
        "cantidad": cantidad,
        "precioUnitario": precio,
        "total": total,
        "pagos": pagos,
        "notas": payload.get("notas") or "",
    })
    state["movimientos_grupos"].insert(0, movimiento)
    _guardar(state)
    await _avisar("movimiento_creado")
    return movimiento


@app.delete("/api/movimientos/{movimiento_id}")
async def eliminar_movimiento(movimiento_id: str) -> Dict[str, Any]:
    state = _estado()
    _buscar(state["movimientos_grupos"], movimiento_id, "Movimiento")
    state["movimientos_grupos"] = [m for m in state["movimientos_grupos"] if m.get("id") != movimiento_id]
    _guardar(state)
    await _avisar("movimiento_eliminado")
    return {"ok": True}


@app.post("/api/movimientos/{movimiento_id}/pagos")
async def registrar_entrega(movimiento_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Registra una entrega parcial: el saldo restante queda en cuenta corriente."""
    state = _estado()
    movimiento = logic.normalizar_movimiento(_buscar(state["movimientos_grupos"], movimiento_id, "Movimiento"))
    saldo = logic.saldo_movimiento(movimiento)
    try:
        monto = int(payload.get("monto"))
    except (TypeError, ValueError):
        _error("El monto de la entrega tiene que ser mayor a 0.")
        raise AssertionError
    if monto <= 0:
        _error("El monto de la entrega tiene que ser mayor a 0.")
    if monto > saldo:
        _error(f"La entrega no puede superar el saldo restante de ${saldo}.")
    actualizado = logic.registrar_pago(movimiento, {"fecha": payload.get("fecha") or logic.hoy_iso(), "monto": monto, "metodo": payload.get("metodo") or "Efectivo", "nota": payload.get("nota") or ""})
    state["movimientos_grupos"] = [actualizado if m.get("id") == movimiento_id else m for m in state["movimientos_grupos"]]
    _guardar(state)
    await _avisar("pago_registrado")
    return actualizado


@app.post("/api/movimientos/{movimiento_id}/liquidar")
async def liquidar_movimiento(movimiento_id: str, payload: Dict[str, Any] = Body(default={})) -> Dict[str, Any]:
    state = _estado()
    movimiento = logic.normalizar_movimiento(_buscar(state["movimientos_grupos"], movimiento_id, "Movimiento"))
    saldo = logic.saldo_movimiento(movimiento)
    if saldo > 0:
        movimiento = logic.registrar_pago(movimiento, {"fecha": payload.get("fecha") or logic.hoy_iso(), "monto": saldo, "metodo": payload.get("metodo") or "Transferencia", "nota": "Liquidación del saldo pendiente."})
        state["movimientos_grupos"] = [movimiento if m.get("id") == movimiento_id else m for m in state["movimientos_grupos"]]
        _guardar(state)
        await _avisar("pago_registrado")
    return movimiento


@app.post("/api/grupos/{grupo_id}/liquidar/{jugador_id}")
async def liquidar_jugador(grupo_id: str, jugador_id: str) -> Dict[str, Any]:
    """Liquida todos los movimientos pendientes de un jugador del grupo."""
    state = _estado()
    _buscar(state["grupos"], grupo_id, "Grupo")
    actualizados = 0
    for indice, movimiento in enumerate(state["movimientos_grupos"]):
        if movimiento.get("grupoId") != grupo_id or movimiento.get("jugadorId") != jugador_id:
            continue
        mov = logic.normalizar_movimiento(movimiento)
        saldo = logic.saldo_movimiento(mov)
        if saldo > 0:
            state["movimientos_grupos"][indice] = logic.registrar_pago(mov, {"fecha": logic.hoy_iso(), "monto": saldo, "metodo": "Transferencia", "nota": "Liquidación total del jugador."})
            actualizados += 1
    _guardar(state)
    await _avisar("pago_registrado")
    return {"ok": True, "liquidados": actualizados, "saldoRestante": logic.saldo_jugador(state, grupo_id, jugador_id)}




# ===========================================================================
# CANJES (PUNTOS, RECOMPENSAS, QR)
# ===========================================================================
@app.get("/api/canje/balances")
async def get_balances() -> Dict[str, Any]:
    state = _estado()
    return {
        "config": {
            "puntosPorPartido": (state.get("canjes_config") or {}).get("puntosPorPartido", 10),
            "puntosPorVictoria": (state.get("canjes_config") or {}).get("puntosPorVictoria", 25),
        },
        "balances": logic.balances_canje(state),
    }


@app.put("/api/canje/config")
async def put_canje_config(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    cfg = state.setdefault("canjes_config", {})
    if "puntosPorPartido" in payload:
        cfg["puntosPorPartido"] = int(payload["puntosPorPartido"])
    if "puntosPorVictoria" in payload:
        cfg["puntosPorVictoria"] = int(payload["puntosPorVictoria"])
    _guardar(state)
    await _avisar("canje_config")
    return cfg


@app.post("/api/canje/cargas")
async def cargar_puntos(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Carga manual de puntos (por ejemplo, al escanear el QR del carnet)."""
    state = _estado()
    jugador = _buscar(state["jugadores_catalogo"], str(payload.get("jugadorId") or ""), "Jugador")
    try:
        puntos = int(payload.get("puntos"))
    except (TypeError, ValueError):
        _error("Ingresá puntos distintos de cero (negativos para restar).")
        raise AssertionError
    if puntos == 0:
        _error("Ingresá puntos distintos de cero (negativos para restar).")
    motivo = str(payload.get("motivo") or "").strip()
    if not motivo:
        _error("El motivo de la carga es obligatorio.")
    carga = {"id": logic.uid("carga"), "jugadorId": jugador["id"], "puntos": puntos, "motivo": motivo, "fecha": payload.get("fecha") or logic.ahora_iso()}
    state.setdefault("canjes_config", {}).setdefault("cargas", []).append(carga)
    _guardar(state)
    await _avisar("canje_carga")
    return carga


@app.post("/api/canje/recompensas")
async def crear_recompensa(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    nombre = str(payload.get("nombre") or "").strip()
    if not nombre:
        _error("La recompensa necesita un nombre.")
    try:
        costo = int(payload.get("costo"))
    except (TypeError, ValueError):
        _error("El costo debe ser mayor a 0.")
        raise AssertionError
    if costo < 1:
        _error("El costo debe ser mayor a 0.")
    recompensa = {
        "id": payload.get("id") or logic.uid("rew"),
        "nombre": nombre,
        "descripcion": str(payload.get("descripcion") or ""),
        "costo": costo,
        "tipo": payload.get("tipo") if payload.get("tipo") in ("turno", "descuento", "producto", "otro") else "otro",
        "activo": payload.get("activo", True) is not False,
    }
    state.setdefault("canjes_config", {}).setdefault("catalogo", []).append(recompensa)
    _guardar(state)
    await _avisar("canje_catalogo")
    return recompensa


@app.put("/api/canje/recompensas/{recompensa_id}")
async def editar_recompensa(recompensa_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    catalogo = (state.get("canjes_config") or {}).get("catalogo", [])
    actual = _buscar(catalogo, recompensa_id, "Recompensa")
    actualizado = {**actual, **payload, "id": recompensa_id}
    if not str(actualizado.get("nombre") or "").strip():
        _error("La recompensa necesita un nombre.")
    state["canjes_config"]["catalogo"] = [actualizado if r.get("id") == recompensa_id else r for r in catalogo]
    _guardar(state)
    await _avisar("canje_catalogo")
    return actualizado


@app.delete("/api/canje/recompensas/{recompensa_id}")
async def eliminar_recompensa(recompensa_id: str) -> Dict[str, Any]:
    state = _estado()
    catalogo = (state.get("canjes_config") or {}).get("catalogo", [])
    _buscar(catalogo, recompensa_id, "Recompensa")
    state["canjes_config"]["catalogo"] = [r for r in catalogo if r.get("id") != recompensa_id]
    _guardar(state)
    await _avisar("canje_catalogo")
    return {"ok": True}


@app.post("/api/canje/canjear")
async def canjear(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    jugador = _buscar(state["jugadores_catalogo"], str(payload.get("jugadorId") or ""), "Jugador")
    catalogo = (state.get("canjes_config") or {}).get("catalogo", [])
    recompensa = _buscar(catalogo, str(payload.get("recompensaId") or ""), "Recompensa")
    if recompensa.get("activo") is False:
        _error("Esta recompensa está desactivada.")
    balance = next((b for b in logic.balances_canje(state) if b["jugador"]["id"] == jugador["id"]), None)
    disponible = (balance or {}).get("disponible", 0)
    costo = int(recompensa.get("costo") or 0)
    if disponible < costo:
        _error(f"Saldo insuficiente: {logic.nombre_completo(jugador)} tiene {disponible} pts y la recompensa cuesta {costo}.")
    canje = {
        "id": logic.uid("canje"),
        "jugadorId": jugador["id"],
        "recompensaId": recompensa["id"],
        "nombre": recompensa["nombre"],
        "costo": costo,
        "fecha": logic.ahora_iso(),
        "estado": "pendiente",
    }
    state.setdefault("canjes_config", {}).setdefault("canjes", []).insert(0, canje)
    _guardar(state)
    await _avisar("canje_realizado")
    return canje


@app.post("/api/canje/canjes/{canje_id}/estado")
async def estado_canje(canje_id: str, payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    state = _estado()
    canjes = (state.get("canjes_config") or {}).get("canjes", [])
    canje = _buscar(canjes, canje_id, "Canje")
    nuevo = payload.get("estado")
    if nuevo not in ("pendiente", "entregado", "cancelado"):
        _error("Estado inválido.")
    canje["estado"] = nuevo
    _guardar(state)
    await _avisar("canje_estado")
    return canje


@app.get("/api/jugadores/qr/{codigo}")
async def resolver_qr(codigo: str) -> Dict[str, Any]:
    state = _estado()
    jugador = logic.resolver_codigo_qr(state, codigo)
    if not jugador:
        _error(f"No se encontró ningún jugador con el código {codigo!r}.", 404)
    return {"jugador": jugador, "balance": next((b for b in logic.balances_canje(state) if b["jugador"]["id"] == jugador["id"]), None)}


@app.get("/api/jugadores/{jugador_id}/qr.png")
async def qr_png(jugador_id: str) -> Any:
    """Genera el QR único del jugador (imagen PNG). Requiere `pip install qrcode[pil]`."""
    try:
        import qrcode  # type: ignore
    except ImportError:
        _error("Instalá la librería QR en el backend: pip install 'qrcode[pil]'.", 501)
        raise AssertionError
    state = _estado()
    jugador = _buscar(state["jugadores_catalogo"], jugador_id, "Jugador")
    imagen = qrcode.make(logic.qr_texto(jugador) if hasattr(logic, "qr_texto") else f"PADCLUB:{jugador_id}")
    import io

    buffer = io.BytesIO()
    imagen.save(buffer, format="PNG")
    return Response(content=buffer.getvalue(), media_type="image/png")


# ===========================================================================
# HISTÓRICO (DUPLAS Y JUGADORES)
# ===========================================================================
@app.get("/api/historico/duplas")
async def get_historico_duplas() -> List[Dict[str, Any]]:
    return logic.analisis_duplas(_estado())


@app.get("/api/historico/jugadores")
async def get_historico_jugadores() -> List[Dict[str, Any]]:
    return logic.analisis_jugadores(_estado())




# ===========================================================================
# CARNET: PLANTILLAS GUARDADAS
# ===========================================================================
@app.get("/api/carnet/plantillas")
async def get_carnet_plantillas() -> List[Dict[str, Any]]:
    return _estado().get("carnet_plantillas", [])


@app.post("/api/carnet/plantillas")
async def guardar_carnet_plantilla(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Guarda una plantilla de carnet (diseño completo: colores, frente y reverso)."""
    state = _estado()
    nombre = str(payload.get("nombre") or "").strip()
    if not nombre:
        _error("La plantilla necesita un nombre.")
    design = payload.get("design")
    if not isinstance(design, dict) or not design.get("caras"):
        _error("La plantilla debe incluir el diseño con las caras de frente y reverso.")
    plantilla = {
        "id": payload.get("id") or logic.uid("plant"),
        "nombre": nombre,
        "creada": logic.ahora_iso(),
        "design": {**design, "plantilla": nombre},
    }
    plantillas = [p for p in state.get("carnet_plantillas", []) if p.get("nombre", "").lower() != nombre.lower()]
    plantillas.append(plantilla)
    state["carnet_plantillas"] = plantillas
    _guardar(state)
    await _avisar("carnet_plantilla_guardada")
    return plantilla


@app.delete("/api/carnet/plantillas/{plantilla_id}")
async def eliminar_carnet_plantilla(plantilla_id: str) -> Dict[str, Any]:
    state = _estado()
    _buscar(state.get("carnet_plantillas", []), plantilla_id, "Plantilla")
    state["carnet_plantillas"] = [p for p in state.get("carnet_plantillas", []) if p.get("id") != plantilla_id]
    _guardar(state)
    await _avisar("carnet_plantilla_eliminada")
    return {"ok": True}


@app.put("/api/club/carnet")
async def actualizar_diseno_carnet(payload: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
    """Reemplaza el diseño completo del carnet (colores + frente + reverso)."""
    state = _estado()
    design = payload.get("design") if isinstance(payload.get("design"), dict) else payload
    if not isinstance(design, dict) or not design.get("caras"):
        _error("El diseño del carnet debe incluir las caras de frente y reverso.")
    state["club"]["carnet_design"] = design
    _guardar(state)
    await _avisar("carnet_design")
    return state["club"]["carnet_design"]


# ===========================================================================
# FRONTEND (build de Vite servido por FastAPI)
# ===========================================================================
_PAGINA_FALTA_UI = """<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Visor de Pádel · Falta compilar la interfaz</title>
    <style>
      body { font-family: system-ui, sans-serif; background: #070b14; color: #e2e8f0; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { max-width: 560px; background: #0f172a; border: 1px solid #1e293b; border-radius: 20px; padding: 28px; }
      h1 { margin: 0 0 10px; font-size: 22px; color: #fff; }
      p { color: #94a3b8; line-height: 1.5; font-size: 14px; }
      pre { background: #020617; border: 1px solid #1e293b; border-radius: 12px; padding: 14px; overflow-x: auto; color: #a3e635; font-size: 13px; }
      .links { display: flex; gap: 10px; margin-top: 18px; flex-wrap: wrap; }
      a { text-decoration: none; font-weight: 700; font-size: 13px; padding: 10px 16px; border-radius: 999px; background: #1e293b; color: #fff; }
      a.primary { background: #a3e635; color: #070b14; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>El servidor Python está activo, pero falta la interfaz web</h1>
      <p>No se encontró <code>dist/index.html</code> ni <code>python/static/index.html</code>. Desde la carpeta principal del proyecto ejecutá:</p>
      <pre>npm install
npm run build
cd python
python main.py</pre>
      <p>Luego volvé a recargar <strong>http://localhost:3000/</strong> para ver el sistema completo.</p>
      <div class="links">
        <a class="primary" href="/docs">Abrir documentación API (/docs)</a>
        <a href="/api/health">Ver estado (/api/health)</a>
      </div>
    </div>
  </body>
</html>"""


# Archivos estáticos del build del frontend (chunks JS/CSS de Next.js en python/static/_next).
# Se monta acá, después de todas las rutas /api/..., para que la API tenga prioridad.
_NEXT_DIR = os.path.join(STATIC_DIR, "_next")
if os.path.isdir(_NEXT_DIR):
    app.mount("/_next", StaticFiles(directory=_NEXT_DIR), name="next-static")


@app.get("/")
async def index() -> Any:
    archivo = _resolver_index()
    if archivo:
        return FileResponse(archivo, media_type="text/html")
    return HTMLResponse(_PAGINA_FALTA_UI, status_code=503)


@app.get("/visor")
@app.get("/visor/")
async def visor() -> Any:
    return await index()


if __name__ == "__main__":
    import uvicorn

    archivo = _resolver_index()
    print("=" * 56)
    print(f"  VISOR DE PÁDEL · http://localhost:{PUERTO}/")
    print(f"  Visor TV       · http://localhost:{PUERTO}/?visor=1")
    print(f"  Docs API       · http://localhost:{PUERTO}/docs")
    if archivo:
        print(f"  Interfaz       · {archivo}")
    else:
        print("  AVISO          · Falta dist/index.html (ejecutá 'npm run build' en la raíz)")
    print("=" * 56)
    uvicorn.run("main:app", host="0.0.0.0", port=PUERTO, reload=False)
