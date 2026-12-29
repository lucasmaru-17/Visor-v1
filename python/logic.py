"""
logic.py — Reglas de negocio del Visor de Pádel.

Reúne lo que en el frontend TypeScript eran `lib/players.ts`, `lib/grupos.ts`
y `lib/competition.ts`:

* Ranking individual por categoría (puntos base + ajustes manuales con motivo).
* Sugerencias de ascenso / descenso de categoría.
* Cuenta corriente de los grupos (pedidos, entregas parciales y liquidaciones).
* Resultados de partidos (sets, ganador, validaciones).
"""
from __future__ import annotations

import random
import time
from copy import deepcopy
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

MIN_PARTIDOS_RANKING = 3
CATEGORIAS = ["8va", "7ma", "6ta", "5ta", "4ta", "3ra", "2da", "1ra"]


# ---------------------------------------------------------------------------
# Utilidades generales
# ---------------------------------------------------------------------------
def uid(prefijo: str = "id") -> str:
    return f"{prefijo}_{int(time.time() * 1000)}_{random.randint(1000, 9999)}"


def ahora_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def hoy_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def normalizar_texto(valor: Any = "") -> str:
    import unicodedata

    texto = unicodedata.normalize("NFD", str(valor or ""))
    texto = "".join(c for c in texto if unicodedata.category(c) != "Mn")
    return texto.strip().lower()


def nombre_completo(jugador: Dict[str, Any]) -> str:
    return f"{jugador.get('nombre', '')} {jugador.get('apellido', '')}".strip()


def nombre_mostrar(jugador: Dict[str, Any]) -> str:
    """Nombre a mostrar en todo el sistema: el apodo si está activado, si no nombre y apellido."""
    apodo = (jugador.get("apodo") or "").strip()
    if jugador.get("usarApodo") and apodo:
        return apodo
    return nombre_completo(jugador) or (jugador.get("nombre") or "")


def nombre_tanteador(jugador: Dict[str, Any]) -> str:
    """Nombre corto para el tanteador: solo el nombre, o el apodo si está activado."""
    apodo = (jugador.get("apodo") or "").strip()
    if jugador.get("usarApodo") and apodo:
        return apodo
    return (jugador.get("nombre") or "").strip()


def nombre_de_clave(catalogo: List[Dict[str, Any]], clave: str) -> str:
    jugador = buscar_jugador(catalogo, clave)
    return nombre_mostrar(jugador) if jugador else (clave or "")


def nombre_tanteador_de_clave(catalogo: List[Dict[str, Any]], clave: str) -> str:
    """Resuelve una clave de pareja al nombre corto del tanteador (si no existe, la primera palabra)."""
    jugador = buscar_jugador(catalogo, clave)
    if jugador:
        return nombre_tanteador(jugador)
    partes = str(clave or "").strip().split()
    return partes[0] if partes else ""


def actualizar_nombres_parejas(state: Dict[str, Any]) -> Dict[str, Any]:
    """Recalcula el nombre visible de cada pareja según el catálogo (respeta el apodo activado)."""
    catalogo = state.get("jugadores_catalogo", [])
    for torneo in state.get("torneos", []):
        for pareja in torneo.get("parejas", []):
            pareja["nombre"] = f"{nombre_de_clave(catalogo, pareja.get('jugador1', ''))} / {nombre_de_clave(catalogo, pareja.get('jugador2', ''))}"
    return state


def nombre_visible(jugador: Dict[str, Any]) -> str:
    apodo = (jugador.get("apodo") or "").strip()
    completo = nombre_completo(jugador)
    return f"{completo} · “{apodo}”" if apodo else completo


def categoria_ascenso(categoria: str) -> Optional[str]:
    indice = CATEGORIAS.index(categoria) if categoria in CATEGORIAS else -1
    return CATEGORIAS[indice + 1] if 0 <= indice < len(CATEGORIAS) - 1 else None


def categoria_descenso(categoria: str) -> Optional[str]:
    indice = CATEGORIAS.index(categoria) if categoria in CATEGORIAS else -1
    return CATEGORIAS[indice - 1] if indice > 0 else None


def buscar_jugador(catalogo: List[Dict[str, Any]], nombre: str) -> Optional[Dict[str, Any]]:
    clave = normalizar_texto(nombre)
    if not clave:
        return None
    for jugador in catalogo:
        claves = {
            normalizar_texto(nombre_completo(jugador)),
            normalizar_texto(jugador.get("nombre")),
            normalizar_texto(jugador.get("apodo")),
        }
        if clave in claves:
            return jugador
    return None


# ---------------------------------------------------------------------------
# Ranking individual
# ---------------------------------------------------------------------------
def _estadistica_vacia() -> Dict[str, Any]:
    return {
        "pj": 0, "pg": 0, "pp": 0,
        "setsFavor": 0, "setsContra": 0,
        "gamesFavor": 0, "gamesContra": 0,
        "puntosBase": 0, "puntosAjustes": 0, "cantidadAjustes": 0,
        "puntos": 0, "rendimiento": 0, "torneos": 0,
    }


def estadisticas_jugadores(state: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
    """Estadísticas individuales con los partidos finalizados de todos los torneos."""
    catalogo = state.get("jugadores_catalogo", [])
    stats: Dict[str, Dict[str, Any]] = {j.get("id"): _estadistica_vacia() for j in catalogo}
    torneos_jugados: Dict[str, set] = {j.get("id"): set() for j in catalogo}

    def sumar(torneo_id: str, nombre: str, gano: bool, sf: int, sc: int, gf: int, gc: int) -> None:
        jugador = buscar_jugador(catalogo, nombre)
        if not jugador:
            return
        datos = stats.setdefault(jugador["id"], _estadistica_vacia())
        datos["pj"] += 1
        datos["pg" if gano else "pp"] += 1
        datos["setsFavor"] += sf
        datos["setsContra"] += sc
        datos["gamesFavor"] += gf
        datos["gamesContra"] += gc
        torneos_jugados.setdefault(jugador["id"], set()).add(torneo_id)

    for torneo in state.get("torneos", []):
        parejas = {p.get("id"): p for p in torneo.get("parejas", [])}
        for partido in torneo.get("partidos", []):
            if partido.get("estado") != "finalizado":
                continue
            pa = parejas.get(partido.get("pareja_a"))
            pb = parejas.get(partido.get("pareja_b"))
            if not pa or not pb:
                continue
            sets = partido.get("sets") or []
            sets_a = sum(1 for s in sets if s.get("games_a", 0) > s.get("games_b", 0))
            sets_b = sum(1 for s in sets if s.get("games_b", 0) > s.get("games_a", 0))
            games_a = sum(s.get("games_a", 0) for s in sets)
            games_b = sum(s.get("games_b", 0) for s in sets)
            gano_a = partido.get("ganador") == partido.get("pareja_a")
            for nombre in (pa.get("jugador1"), pa.get("jugador2")):
                sumar(torneo.get("id", ""), nombre or "", gano_a, sets_a, sets_b, games_a, games_b)
            for nombre in (pb.get("jugador1"), pb.get("jugador2")):
                sumar(torneo.get("id", ""), nombre or "", not gano_a, sets_b, sets_a, games_b, games_a)

    ajustes: Dict[str, Dict[str, int]] = {}
    for ajuste in state.get("ajustes_ranking", []):
        jid = ajuste.get("jugadorId")
        if not jid:
            continue
        datos = ajustes.setdefault(jid, {"puntos": 0, "cantidad": 0})
        datos["puntos"] += int(ajuste.get("puntos") or 0)
        datos["cantidad"] += 1

    for jid, datos in stats.items():
        base = max(0, round(datos["pg"] * 100 + datos["pj"] * 10 + (datos["setsFavor"] - datos["setsContra"]) * 25 + (datos["gamesFavor"] - datos["gamesContra"]) * 2))
        ajuste = ajustes.get(jid, {"puntos": 0, "cantidad": 0})
        datos["puntosBase"] = base
        datos["puntosAjustes"] = ajuste["puntos"]
        datos["cantidadAjustes"] = ajuste["cantidad"]
        datos["puntos"] = max(0, base + ajuste["puntos"])
        datos["rendimiento"] = round((datos["pg"] / datos["pj"]) * 100) if datos["pj"] else 0
        datos["torneos"] = len(torneos_jugados.get(jid, set()))
    return stats


GENEROS = ("Caballero", "Dama")


def ranking_categoria(state: Dict[str, Any], categoria: str, genero: Optional[str] = None) -> List[Dict[str, Any]]:
    """Ranking de una categoría con estado de ascenso / descenso sugerido.

    Caballeros y damas compiten por separado: con `genero` solo entran los de esa rama.
    """
    stats = estadisticas_jugadores(state)
    filas = []
    for jugador in state.get("jugadores_catalogo", []):
        if jugador.get("categoria") != categoria:
            continue
        if genero and (jugador.get("genero") or "Dama") != genero:
            continue
        datos = stats.get(jugador.get("id"), _estadistica_vacia())
        filas.append({"jugador": jugador, **datos})

    filas.sort(
        key=lambda f: (
            -f["puntos"],
            -f["rendimiento"],
            -((f["gamesFavor"]) - (f["gamesContra"])),
            nombre_completo(f["jugador"]).lower(),
        )
    )

    elegibles = [f for f in filas if f["pj"] >= MIN_PARTIDOS_RANKING]
    cupos = 2 if len(elegibles) >= 8 else (1 if len(elegibles) >= 4 else 0)
    promedio = sum(f["puntos"] for f in elegibles) / len(elegibles) if elegibles else 0
    posicion_elegible = {f["jugador"]["id"]: i + 1 for i, f in enumerate(elegibles)}

    resultado: List[Dict[str, Any]] = []
    for indice, fila in enumerate(filas):
        jugador = fila["jugador"]
        rank = posicion_elegible.get(jugador["id"])
        elegible = rank is not None
        estado = "mantiene" if elegible else "sin-datos"
        destino: Optional[str] = None
        motivo = (
            "Mantiene la categoría: no está en zona de ascenso ni de descenso."
            if elegible
            else f"Sin datos suficientes: necesita {MIN_PARTIDOS_RANKING} partidos finalizados."
        )

        if elegible and cupos and rank <= cupos:
            sube = fila["rendimiento"] >= 55 or fila["puntos"] >= promedio * 1.15
            destino_asc = categoria_ascenso(categoria)
            if sube and destino_asc:
                estado, destino = "ascenso", destino_asc
                motivo = f"Ascenso sugerido: {rank}° entre elegibles, {fila['rendimiento']}% de victorias y {fila['puntos']} pts."
            elif not destino_asc:
                motivo = "Está en 1ra, la categoría máxima: no puede ascender más."
            else:
                motivo = "Está arriba en el ranking, pero todavía no alcanza el rendimiento mínimo de ascenso (55%)."

        if elegible and cupos and rank > len(elegibles) - cupos:
            baja = fila["rendimiento"] <= 45 or fila["puntos"] <= promedio * 0.85
            destino_desc = categoria_descenso(categoria)
            if baja and destino_desc:
                estado, destino = "descenso", destino_desc
                motivo = f"Descenso sugerido: {rank}° entre elegibles, {fila['rendimiento']}% de victorias y {fila['puntos']} pts."
            elif not destino_desc:
                motivo = "Está en 8va, la categoría inicial: no puede descender más."
            else:
                motivo = "Está abajo en el ranking, pero su rendimiento todavía no cae al mínimo de descenso (45%)."

        resultado.append({
            **fila,
            "posicion": indice + 1,
            "elegible": elegible,
            "estado": estado,
            "destino": destino,
            "motivo": motivo,
        })
    return resultado


def movimientos_sugeridos(state: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Ascensos y descensos sugeridos. Cada rama (caballeros / damas) se evalúa por separado."""
    sugerencias: List[Dict[str, Any]] = []
    for genero in GENEROS:
        for categoria in CATEGORIAS:
            for fila in ranking_categoria(state, categoria, genero):
                if fila["estado"] in ("ascenso", "descenso") and fila.get("destino"):
                    sugerencias.append({
                        "jugador": fila["jugador"],
                        "genero": genero,
                        "desde": categoria,
                        "hasta": fila["destino"],
                        "tipo": fila["estado"],
                        "motivo": fila["motivo"],
                    })
    return sugerencias


def aplicar_movimientos(state: Dict[str, Any], movimientos: List[Dict[str, Any]], motivo_manual: Optional[str] = None) -> Dict[str, Any]:
    """Aplica ascensos / descensos al catálogo y a los jugadores de cada torneo."""
    nuevo = deepcopy(state)
    cambios = {}
    for mov in movimientos:
        jugador = mov.get("jugador") or {}
        jid = jugador.get("id")
        desde, hasta = mov.get("desde"), mov.get("hasta")
        if not jid or not desde or not hasta:
            continue
        cambios[jid] = {"desde": desde, "hasta": hasta, "motivo": motivo_manual or mov.get("motivo") or f"Movimiento de {desde} a {hasta}."}

    fecha = ahora_iso()

    def mover(jugador: Dict[str, Any]) -> Dict[str, Any]:
        cambio = cambios.get(jugador.get("id"))
        if not cambio:
            return jugador
        actualizado = dict(jugador)
        actualizado["categoria"] = cambio["hasta"]
        actualizado["historialCategorias"] = list(jugador.get("historialCategorias") or []) + [{
            "fecha": fecha,
            "desde": cambio["desde"],
            "hasta": cambio["hasta"],
            "motivo": cambio["motivo"],
        }]
        return actualizado

    nuevo["jugadores_catalogo"] = [mover(j) for j in nuevo.get("jugadores_catalogo", [])]
    for torneo in nuevo.get("torneos", []):
        torneo["jugadores"] = [mover(j) for j in torneo.get("jugadores", [])]
    return nuevo


# ---------------------------------------------------------------------------
# Cuenta corriente de grupos
# ---------------------------------------------------------------------------
def pagos_de(movimiento: Dict[str, Any]) -> int:
    return sum(int(p.get("monto") or 0) for p in (movimiento.get("pagos") or []))


def saldo_movimiento(movimiento: Dict[str, Any]) -> int:
    return max(0, int(movimiento.get("total") or 0) - pagos_de(movimiento))


def estado_calculado(movimiento: Dict[str, Any]) -> str:
    saldo = saldo_movimiento(movimiento)
    if saldo <= 0:
        return "pagado"
    return "parcial" if pagos_de(movimiento) > 0 else "pendiente"


def normalizar_movimiento(movimiento: Dict[str, Any]) -> Dict[str, Any]:
    base = dict(movimiento)
    base["pagos"] = list(base.get("pagos") or [])
    base["total"] = int(base.get("total") or 0)
    base["cantidad"] = int(base.get("cantidad") or 1)
    base["precioUnitario"] = int(base.get("precioUnitario") or 0)
    base["estado"] = estado_calculado(base)
    return base


def movimientos_grupo(state: Dict[str, Any], grupo_id: str) -> List[Dict[str, Any]]:
    movs = [normalizar_movimiento(m) for m in state.get("movimientos_grupos", []) if m.get("grupoId") == grupo_id]
    return sorted(movs, key=lambda m: m.get("fecha", ""), reverse=True)


def saldo_jugador(state: Dict[str, Any], grupo_id: str, jugador_id: str) -> int:
    return sum(saldo_movimiento(m) for m in movimientos_grupo(state, grupo_id) if m.get("jugadorId") == jugador_id)


def saldo_grupo(state: Dict[str, Any], grupo_id: str) -> int:
    return sum(saldo_movimiento(m) for m in movimientos_grupo(state, grupo_id))


def total_cargado_grupo(state: Dict[str, Any], grupo_id: str) -> int:
    return sum(int(m.get("total") or 0) for m in movimientos_grupo(state, grupo_id))


def total_pagado_grupo(state: Dict[str, Any], grupo_id: str) -> int:
    return sum(pagos_de(m) for m in movimientos_grupo(state, grupo_id))


def registrar_pago(movimiento: Dict[str, Any], pago: Dict[str, Any]) -> Dict[str, Any]:
    actualizado = dict(movimiento)
    actualizado["pagos"] = list(movimiento.get("pagos") or []) + [{**pago, "id": uid("pago")}]
    return normalizar_movimiento(actualizado)


# ---------------------------------------------------------------------------
# Partidos
# ---------------------------------------------------------------------------
def resumen_sets(sets: List[Dict[str, Any]]) -> Tuple[int, int, int, int]:
    sets_a = sum(1 for s in sets if int(s.get("games_a", 0)) > int(s.get("games_b", 0)))
    sets_b = sum(1 for s in sets if int(s.get("games_b", 0)) > int(s.get("games_a", 0)))
    games_a = sum(int(s.get("games_a", 0)) for s in sets)
    games_b = sum(int(s.get("games_b", 0)) for s in sets)
    return sets_a, sets_b, games_a, games_b


def validar_resultado(partido: Dict[str, Any]) -> Optional[str]:
    if partido.get("estado") != "finalizado":
        return None
    sets = partido.get("sets") or []
    if not partido.get("pareja_a") or not partido.get("pareja_b"):
        return "Todavía no están definidas las dos parejas de este cruce."
    if not sets:
        return "Cargá al menos un set para finalizar el partido."
    for s in sets:
        a, b = s.get("games_a"), s.get("games_b")
        if not isinstance(a, int) or not isinstance(b, int) or a < 0 or b < 0 or a == b:
            return "Los games deben ser números enteros y no pueden quedar empatados."
    sets_a, sets_b, _, _ = resumen_sets(sets)
    if sets_a == sets_b:
        return "El resultado está empatado. Cargá el set decisivo para finalizar."
    return None


def guardar_partido(torneo: Dict[str, Any], partido: Dict[str, Any]) -> Dict[str, Any]:
    """Inserta o actualiza un partido en el torneo, numerando sets y calculando ganador."""
    datos = dict(partido)
    sets = [dict(s) for s in (datos.get("sets") or [])]
    for i, s in enumerate(sets, start=1):
        s["set"] = i
    datos["sets"] = sets
    if datos.get("estado") == "finalizado" and sets:
        sets_a, sets_b, _, _ = resumen_sets(sets)
        if sets_a != sets_b:
            datos["ganador"] = datos.get("pareja_a") if sets_a > sets_b else datos.get("pareja_b")
    elif datos.get("estado") != "finalizado":
        datos["ganador"] = None

    partidos = list(torneo.get("partidos") or [])
    for i, existente in enumerate(partidos):
        if existente.get("id") == datos.get("id"):
            partidos[i] = {**existente, **datos}
            break
    else:
        partidos.append(datos)
    torneo["partidos"] = partidos
    return datos

# ---------------------------------------------------------------------------
# Canjes: puntos, saldos e historial
# ---------------------------------------------------------------------------
def puntos_por_jugar(state: Dict[str, Any]) -> Dict[str, Dict[str, int]]:
    """Puntos ganados en cancha por cada jugador (torneos + desafíos finalizados)."""
    cfg = state.get("canjes_config") or {}
    por_partido = int(cfg.get("puntosPorPartido") or 0)
    por_victoria = int(cfg.get("puntosPorVictoria") or 0)
    catalogo = state.get("jugadores_catalogo", [])
    stats: Dict[str, Dict[str, int]] = {}

    def sumar(nombre: str, gano: bool) -> None:
        jugador = buscar_jugador(catalogo, nombre)
        if not jugador:
            return
        datos = stats.setdefault(jugador["id"], {"jugados": 0, "ganados": 0, "puntos": 0})
        datos["jugados"] += 1
        datos["puntos"] += por_partido
        if gano:
            datos["ganados"] += 1
            datos["puntos"] += por_victoria

    for torneo in state.get("torneos", []):
        parejas = {p.get("id"): p for p in torneo.get("parejas", [])}
        for partido in torneo.get("partidos", []):
            if partido.get("estado") != "finalizado":
                continue
            pa = parejas.get(partido.get("pareja_a"))
            pb = parejas.get(partido.get("pareja_b"))
            if not pa or not pb:
                continue
            gano_a = partido.get("ganador") == partido.get("pareja_a")
            for nombre in (pa.get("jugador1"), pa.get("jugador2")):
                sumar(nombre or "", gano_a)
            for nombre in (pb.get("jugador1"), pb.get("jugador2")):
                sumar(nombre or "", not gano_a)
    for desafio in state.get("desafios", []):
        if desafio.get("estado") != "finalizado":
            continue
        gano_a = desafio.get("ganador") == desafio.get("parejaA")
        for nombre in desafio.get("jugadoresA") or []:
            sumar(nombre, gano_a)
        for nombre in desafio.get("jugadoresB") or []:
            sumar(nombre, not gano_a)
    return stats


def balances_canje(state: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Saldo de puntos disponible de cada socio: jugados + cargas manuales − canjes."""
    cfg = state.get("canjes_config") or {}
    cargas = cfg.get("cargas") or []
    canjes = [c for c in (cfg.get("canjes") or []) if c.get("estado") != "cancelado"]
    por_jugar = puntos_por_jugar(state)
    resultado = []
    for jugador in state.get("jugadores_catalogo", []):
        pj = por_jugar.get(jugador.get("id"), {"jugados": 0, "ganados": 0, "puntos": 0})
        manuales = sum(int(c.get("puntos") or 0) for c in cargas if c.get("jugadorId") == jugador.get("id"))
        canjeado = sum(int(c.get("costo") or 0) for c in canjes if c.get("jugadorId") == jugador.get("id"))
        resultado.append({
            "jugador": jugador,
            "jugados": pj["jugados"],
            "ganados": pj["ganados"],
            "porPartidos": pj["puntos"],
            "manuales": manuales,
            "canjeado": canjeado,
            "disponible": max(0, pj["puntos"] + manuales - canjeado),
        })
    return sorted(resultado, key=lambda b: (-b["disponible"], -b["porPartidos"], nombre_completo(b["jugador"]).lower()))


# ---------------------------------------------------------------------------
# Histórico: duplas y jugadores
# ---------------------------------------------------------------------------
def _clave_dupla(a: str, b: str) -> str:
    return "__".join(sorted([normalizar_texto(a), normalizar_texto(b)]))


def analisis_duplas(state: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Todas las duplas que se formaron alguna vez (fijas o no), en torneos y desafíos."""
    catalogo = state.get("jugadores_catalogo", [])
    mapa: Dict[str, Dict[str, Any]] = {}

    def registrar(n1: str, n2: str, fecha: str, fuente: str, gano: Optional[bool], finalizado: bool) -> None:
        if not n1 or not n2 or normalizar_texto(n1) == normalizar_texto(n2):
            return
        clave = _clave_dupla(n1, n2)
        primero = clave.split("__")[0]
        nombres = [n1, n2] if normalizar_texto(n1) == primero else [n2, n1]
        dupla = mapa.get(clave)
        if not dupla:
            dupla = {
                "clave": clave,
                "nombres": nombres,
                "jugadores": [buscar_jugador(catalogo, nombres[0]), buscar_jugador(catalogo, nombres[1])],
                "veces": 0, "finalizados": 0, "ganados": 0, "perdidos": 0, "rendimiento": 0,
                "torneos": [], "primera": fecha or "9999", "ultima": "",
            }
            mapa[clave] = dupla
        dupla["veces"] += 1
        if finalizado:
            dupla["finalizados"] += 1
            if gano is True:
                dupla["ganados"] += 1
            if gano is False:
                dupla["perdidos"] += 1
        if fuente and fuente not in dupla["torneos"]:
            dupla["torneos"].append(fuente)
        if fecha:
            dupla["primera"] = min(dupla["primera"], fecha)
            dupla["ultima"] = max(dupla["ultima"], fecha)

    for torneo in state.get("torneos", []):
        parejas = {p.get("id"): p for p in torneo.get("parejas", [])}
        for partido in torneo.get("partidos", []):
            if partido.get("estado") == "pendiente":
                continue
            pa = parejas.get(partido.get("pareja_a"))
            pb = parejas.get(partido.get("pareja_b"))
            if not pa or not pb:
                continue
            finalizado = partido.get("estado") == "finalizado"
            gano_a = (partido.get("ganador") == partido.get("pareja_a")) if finalizado else None
            fecha = (partido.get("horario") or "")[:10]
            registrar(pa.get("jugador1", ""), pa.get("jugador2", ""), fecha, torneo.get("nombre", ""), gano_a, finalizado)
            registrar(pb.get("jugador1", ""), pb.get("jugador2", ""), fecha, torneo.get("nombre", ""), (not gano_a) if gano_a is not None else None, finalizado)

    for desafio in state.get("desafios", []):
        if desafio.get("estado") in ("programado", "cancelado"):
            continue
        finalizado = desafio.get("estado") == "finalizado"
        gano_a = (desafio.get("ganador") == desafio.get("parejaA")) if finalizado else None
        ja = desafio.get("jugadoresA") or [x.strip() for x in str(desafio.get("parejaA") or "").split("/")]
        jb = desafio.get("jugadoresB") or [x.strip() for x in str(desafio.get("parejaB") or "").split("/")]
        registrar(ja[0] if len(ja) > 0 else "", ja[1] if len(ja) > 1 else "", desafio.get("fecha", ""), "Desafíos", gano_a, finalizado)
        registrar(jb[0] if len(jb) > 0 else "", jb[1] if len(jb) > 1 else "", desafio.get("fecha", ""), "Desafíos", (not gano_a) if gano_a is not None else None, finalizado)

    lista = list(mapa.values())
    for dupla in lista:
        dupla["rendimiento"] = round((dupla["ganados"] / dupla["finalizados"]) * 100) if dupla["finalizados"] else 0
        if dupla["primera"] == "9999":
            dupla["primera"] = ""
    return sorted(lista, key=lambda d: (-d["veces"], -d["ganados"], d["nombres"][0].lower()))


def analisis_jugadores(state: Dict[str, Any]) -> List[Dict[str, Any]]:
    catalogo = state.get("jugadores_catalogo", [])
    duplas = analisis_duplas(state)
    mapa: Dict[str, Dict[str, Any]] = {}

    def obtener(nombre: str) -> Dict[str, Any]:
        clave = normalizar_texto(nombre)
        h = mapa.get(clave)
        if not h:
            jugador = buscar_jugador(catalogo, nombre)
            h = {
                "jugador": jugador,
                "nombre": nombre_completo(jugador) if jugador else nombre,
                "partidos": 0, "finalizados": 0, "ganados": 0, "perdidos": 0,
                "rendimiento": 0, "desafios": 0, "torneos": [],
                "mejorDupla": None, "duplaFrecuente": None,
            }
            mapa[clave] = h
        return h

    for torneo in state.get("torneos", []):
        parejas = {p.get("id"): p for p in torneo.get("parejas", [])}
        for partido in torneo.get("partidos", []):
            if partido.get("estado") == "pendiente":
                continue
            pa = parejas.get(partido.get("pareja_a"))
            pb = parejas.get(partido.get("pareja_b"))
            if not pa or not pb:
                continue
            finalizado = partido.get("estado") == "finalizado"
            gano_a = (partido.get("ganador") == partido.get("pareja_a")) if finalizado else None
            for nombre in (pa.get("jugador1"), pa.get("jugador2")):
                h = obtener(nombre or "")
                h["partidos"] += 1
                if gano_a is not None:
                    h["finalizados"] += 1
                    h["ganados" if gano_a else "perdidos"] += 1
                if torneo.get("nombre") and torneo.get("nombre") not in h["torneos"]:
                    h["torneos"].append(torneo.get("nombre"))
            for nombre in (pb.get("jugador1"), pb.get("jugador2")):
                h = obtener(nombre or "")
                h["partidos"] += 1
                if gano_a is not None:
                    h["finalizados"] += 1
                    h["ganados" if not gano_a else "perdidos"] += 1
                if torneo.get("nombre") and torneo.get("nombre") not in h["torneos"]:
                    h["torneos"].append(torneo.get("nombre"))

    for desafio in state.get("desafios", []):
        if desafio.get("estado") in ("programado", "cancelado"):
            continue
        finalizado = desafio.get("estado") == "finalizado"
        gano_a = (desafio.get("ganador") == desafio.get("parejaA")) if finalizado else None
        ja = desafio.get("jugadoresA") or [x.strip() for x in str(desafio.get("parejaA") or "").split("/")]
        jb = desafio.get("jugadoresB") or [x.strip() for x in str(desafio.get("parejaB") or "").split("/")]
        for indice, nombre in enumerate(list(ja) + list(jb)):
            if not nombre:
                continue
            h = obtener(nombre)
            h["partidos"] += 1
            h["desafios"] += 1
            gano = gano_a if indice < 2 else ((not gano_a) if gano_a is not None else None)
            if gano is not None:
                h["finalizados"] += 1
                h["ganados" if gano else "perdidos"] += 1

    for dupla in duplas:
        for i, nombre in enumerate(dupla["nombres"]):
            h = mapa.get(normalizar_texto(nombre))
            if not h:
                continue
            otro = dupla["nombres"][1 - i]
            if not h["duplaFrecuente"] or dupla["veces"] > h["duplaFrecuente"]["veces"]:
                h["duplaFrecuente"] = {"nombre": otro, "veces": dupla["veces"]}
            if dupla["ganados"] > 0 and (not h["mejorDupla"] or dupla["ganados"] > h["mejorDupla"]["ganados"]):
                h["mejorDupla"] = {"nombre": otro, "veces": dupla["veces"], "ganados": dupla["ganados"]}

    lista = list(mapa.values())
    for h in lista:
        h["rendimiento"] = round((h["ganados"] / h["finalizados"]) * 100) if h["finalizados"] else 0
    return sorted(lista, key=lambda h: (-h["partidos"], -h["ganados"], h["nombre"].lower()))


def resolver_codigo_qr(state: Dict[str, Any], codigo: str) -> Optional[Dict[str, Any]]:
    limpio = str(codigo or "").strip().upper()
    if not limpio:
        return None
    prefijo = "PADCLUB:"
    sin_prefijo = limpio[len(prefijo):] if limpio.startswith(prefijo) else limpio
    for jugador in state.get("jugadores_catalogo", []):
        if jugador.get("id", "").upper() == sin_prefijo:
            return jugador
    for jugador in state.get("jugadores_catalogo", []):
        if str(jugador.get("numeroSocio") or "").zfill(4) == sin_prefijo.zfill(4):
            return jugador
    return None
