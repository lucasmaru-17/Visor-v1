"""
smoke_test.py — Pruebas de humo del backend Python (sin servidor real).

Ejecutar:
    cd python
    python smoke_test.py

Usa `TestClient` de FastAPI y reemplaza el cliente HTTP del tanteador por un
doble de prueba, para verificar todo el flujo sin depender del tanteador real.
"""
from __future__ import annotations

import os
import sys
import tempfile

os.environ["VISOR_DATA_DIR"] = tempfile.mkdtemp(prefix="visor-padel-test-")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from unittest.mock import patch  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402
import tanteador  # noqa: E402

client = TestClient(main.app)
LLAMADAS: list = []
COMPROBACIONES = 0


def ok(condicion: bool, mensaje: str) -> None:
    global COMPROBACIONES
    if not condicion:
        raise AssertionError(f"FALLÓ: {mensaje}")
    COMPROBACIONES += 1


def fake_pedir(url, metodo="GET", payload=None, timeout=None):
    """Doble de prueba del tanteador: registra llamadas y simula respuestas."""
    LLAMADAS.append({"url": url, "metodo": metodo, "payload": payload})
    if "/api/press" in url:
        return 200, {"ok": True}
    if metodo == "POST":
        return 200, {"ok": True}
    return 200, {
        "t1": {"sets": [6, 6]},
        "t2": {"sets": [3, 4]},
        "currentSet": 1,
        "matchOver": True,
        "keys": {"res": "r"},
    }


def main_test() -> None:  # noqa: F811
    with patch.object(tanteador, "_pedir", side_effect=fake_pedir):
        # --- Salud y estado inicial -------------------------------------
        salud = client.get("/api/health")
        ok(salud.status_code == 200 and salud.json()["ok"], "GET /api/health responde ok")
        estado = client.get("/api/state").json()
        ok(any(p["id"] == "prod_grip" for p in estado["productos"]), "El estado inicial trae el catálogo de productos por defecto")

        # --- Club: título, logo y URL global del tanteador ---------------
        t1 = client.post("/api/torneos", json={"nombre": "Encuentro Damas", "formato": "liga"}).json()
        t2 = client.post("/api/torneos", json={"nombre": "Mixto Verano"}).json()
        ok(t1["configuracion"]["tanteador_url"] == "http://localhost:8000", "El torneo nuevo hereda la URL global por defecto")
        club = client.put("/api/club", json={"titulo": "MAIPU PADEL", "subtitulo": "Club Oficial", "tanteador_url": "http://192.168.1.50:8000"}).json()
        ok(club["titulo"] == "MAIPU PADEL", "PUT /api/club actualiza el título de marca")
        torneos = client.get("/api/torneos").json()
        ok(all(t["configuracion"]["tanteador_url"] == "http://192.168.1.50:8000" for t in torneos), "La URL del tanteador se replica en TODOS los torneos")
        ok(client.get("/api/state").json()["club"]["subtitulo"] == "Club Oficial", "El subtítulo queda persistido")

        # --- Jugadores: validaciones y ficha completa ---------------------
        sin_apellido = client.post("/api/jugadores", json={"nombre": "Ana"})
        ok(sin_apellido.status_code == 400 and "apellido" in sin_apellido.json()["detail"].lower(), "El apellido es obligatorio")
        ana = client.post("/api/jugadores", json={"nombre": "Ana", "apellido": "Ruiz", "apodo": "Anita", "categoria": "3ra", "genero": "F", "posicion": "Revés", "telefono": "261 555 1234", "notas": "Prefiere jugar a la mañana"}).json()
        ok(ana["categoria"] == "3ra" and ana["genero"] == "Dama" and ana["posicion"] == "Revés", "La ficha normaliza categoría, género y posición")
        ok(ana["notas"] == "Prefiere jugar a la mañana", "La nota queda guardada en la ficha")
        duplicado = client.post("/api/jugadores", json={"nombre": "Ana", "apellido": "Ruiz"})
        ok(duplicado.status_code == 400, "No se permiten jugadores duplicados por nombre y apellido")
        editado = client.put(f"/api/jugadores/{ana['id']}", json={"apodo": "La Jefa", "categoria": "2da"}).json()
        ok(editado["apodo"] == "La Jefa" and editado["categoria"] == "2da", "PUT /api/jugadores/{id} edita la ficha")

        # --- Ranking: ajuste manual con motivo y explicación --------------
        sin_motivo = client.post("/api/ranking/ajustes", json={"jugadorId": ana["id"], "puntos": 50})
        ok(sin_motivo.status_code == 400 and "motivo" in sin_motivo.json()["detail"].lower(), "El motivo del ajuste es obligatorio")
        ajuste = client.post("/api/ranking/ajustes", json={"jugadorId": ana["id"], "puntos": 50, "motivo": "Bonus por ganar el desafío del sábado"}).json()
        explicacion = client.get(f"/api/ranking/jugador/{ana['id']}/explicacion").json()
        ok(explicacion["puntosAjustes"] == 50, "El ajuste manual suma 50 puntos")
        ok(any("Bonus por ganar el desafío" in a["motivo"] for a in explicacion["ajustes"]), "El motivo del ajuste se puede consultar después")
        ok(client.delete(f"/api/ranking/ajustes/{ajuste['id']}").json()["ok"], "Se puede eliminar un ajuste manual")

        # --- Partidos: en juego sincroniza con el tanteador ---------------
        for nombre in ("Bea", "Carla", "Dana"):
            client.post("/api/jugadores", json={"nombre": nombre, "apellido": "Test", "categoria": "3ra"})
        estado = client.get("/api/state").json()
        torneo = estado["torneos"][0]
        base_pareja = {"puntos": 0, "pj": 0, "pg": 0, "pp": 0, "sets_favor": 0, "sets_contra": 0, "games_favor": 0, "games_contra": 0}
        torneo["parejas"] = [
            {"id": "pareja_1", "jugador1": "Ana", "jugador2": "Bea", "nombre": "Ana / Bea", **base_pareja},
            {"id": "pareja_2", "jugador1": "Carla", "jugador2": "Dana", "nombre": "Carla / Dana", **base_pareja},
        ]
        torneo["partidos"] = [{
            "id": "partido_1", "pareja_a": "pareja_1", "pareja_b": "pareja_2",
            "horario": "2026-12-01T19:00", "cancha": "Cancha 2", "mejor_de": 3,
            "sets": [], "ganador": None, "estado": "pendiente", "fase": "liga",
        }]
        client.put("/api/state", json=estado)

        LLAMADAS.clear()
        en_juego = client.post(f"/api/torneos/{torneo['id']}/partidos/partido_1/en-juego").json()
        ok(en_juego["tanteador"]["estado"] == "enviado", "Al pasar a en_juego se envía al tanteador")
        envio = LLAMADAS[-1]
        ok(envio["url"] == "http://192.168.1.50:8000/api/state" and envio["metodo"] == "POST", "Se usa la URL global con POST /api/state")
        ok(envio["payload"]["court_id"] == 2, "El payload incluye court_id de la cancha")
        ok(envio["payload"]["name-t1p1"] == "Ana" and envio["payload"]["name-t1p2"] == "Bea" and envio["payload"]["name-t2p1"] == "Carla" and envio["payload"]["name-t2p2"] == "Dana", "Se envían los 4 nombres de jugadores")
        ok(en_juego["partido"]["tanteador_estado"] == "enviado", "El partido guarda el estado del tanteador")
        urls = [f"{c['metodo']} {c['url']}" for c in LLAMADAS]
        indice_press = next((i for i, u in enumerate(urls) if "/api/press" in u), -1)
        indice_state = max(i for i, u in enumerate(urls) if u.startswith("POST") and u.endswith("/api/state"))
        ok(indice_press != -1 and indice_press < indice_state, "Al poner en juego se reinicia el tanteador antes de enviar los nombres")
        ok(en_juego["tanteador"]["mensaje"].startswith("Marcador reiniciado a 0."), "El mensaje informa el reinicio automático del marcador")
        ok(" " not in envio["payload"]["name-t1p1"] and envio["payload"]["name-t2p2"] == "Dana", "Al tanteador solo se envía el nombre, sin apellido")

        invertido = client.post(f"/api/torneos/{torneo['id']}/partidos/partido_1/invertir").json()
        ok(invertido["partido"]["invertir_tanteador"] is True, "Invertir lados cambia la bandera del partido")
        envio_inv = LLAMADAS[-1]["payload"]
        ok(envio_inv["name-t1p1"] == "Carla" and envio_inv["name-t2p1"] == "Ana" and envio_inv["invertir_tanteador"] is True, "Al invertir se intercambian t1 y t2 en el tanteador")
        client.post(f"/api/torneos/{torneo['id']}/partidos/partido_1/invertir")

        auto = client.post(f"/api/torneos/{torneo['id']}/partidos/partido_1/auto").json()
        ok(auto["resumen"] == "6-3, 6-4", "Auto importa el marcador del tanteador (6-3, 6-4)")
        ok(auto["partido"]["estado"] == "finalizado" and auto["partido"]["ganador"] == "pareja_1", "Auto finaliza el partido y calcula el ganador")

        reset = client.post(f"/api/torneos/{torneo['id']}/partidos/partido_1/reset").json()
        ok(reset["ok"] is True and any("/api/press" in c["url"] for c in LLAMADAS), "Reset envía POST /api/press para poner el marcador en 0")

        # --- Apodo activado: reemplaza nombre y apellido en todo el sistema ----
        con_apodo = client.put(f"/api/jugadores/{ana['id']}", json={"usarApodo": True}).json()
        ok(con_apodo["usarApodo"] is True, "Se puede activar el apodo en la ficha del jugador")
        estado = client.get("/api/state").json()
        pareja_ana = next(p for p in estado["torneos"][0]["parejas"] if p["id"] == "pareja_1")
        ok(pareja_ana["nombre"] == "La Jefa / Bea Test", "La pareja muestra el apodo en lugar de nombre y apellido")
        sync_apodo = client.post("/api/tanteador/sync", json={"torneoId": torneo["id"], "partidoId": "partido_1"}).json()
        ok(sync_apodo["estado"] == "enviado" and LLAMADAS[-1]["payload"]["name-t1p1"] == "La Jefa", "Con apodo activo, al tanteador se envía el apodo")
        sin_apodo = client.put(f"/api/jugadores/{ana['id']}", json={"usarApodo": False}).json()
        ok(sin_apodo["usarApodo"] is False, "El apodo se puede desactivar")
        sin_nombre = client.put(f"/api/jugadores/{ana['id']}", json={"usarApodo": True, "apodo": ""}).json()
        ok(sin_nombre["usarApodo"] is False, "Sin apodo cargado no se puede activar la opción")
        client.put(f"/api/jugadores/{ana['id']}", json={"apodo": "La Jefa", "usarApodo": False})

        # --- Ascensos y descensos ----------------------------------------
        estado = client.get("/api/state").json()
        torneo = estado["torneos"][0]
        jugadores = [f"J{i}" for i in range(1, 9)]
        ids = []
        for nombre in jugadores:
            creado = client.post("/api/jugadores", json={"nombre": nombre, "apellido": "Ascenso", "categoria": "4ta"}).json()
            ids.append(creado["id"])
        estado = client.get("/api/state").json()
        torneo = estado["torneos"][0]
        parejas = []
        for i in range(4):
            parejas.append({"id": f"p_asc_{i+1}", "jugador1": jugadores[i * 2], "jugador2": jugadores[i * 2 + 1], "nombre": f"{jugadores[i * 2]} / {jugadores[i * 2 + 1]}", **base_pareja})
        partidos = []
        for i in range(4):
            for j in range(i + 1, 4):
                partidos.append({
                    "id": f"pt_asc_{i}_{j}", "pareja_a": f"p_asc_{i+1}", "pareja_b": f"p_asc_{j+1}",
                    "horario": "", "cancha": "", "mejor_de": 1,
                    "sets": [{"set": 1, "games_a": 4, "games_b": 0}],
                    "ganador": f"p_asc_{i+1}", "estado": "finalizado", "fase": "liga",
                })
        torneo["parejas"].extend(parejas)
        torneo["partidos"].extend(partidos)
        client.put("/api/state", json=estado)
        sugeridos = client.get("/api/ranking/movimientos/sugeridos").json()["movimientos"]
        ok(len(sugeridos) >= 4, "El ranking sugiere ascensos y descensos con 4 parejas y 3 partidos cada una")
        ok(all(m["desde"] == "4ta" and m["hasta"] in ("3ra", "5ta") for m in sugeridos), "Los movimientos son de una categoría por vez")
        aplicado = client.post("/api/ranking/aplicar", json={"movimientos": sugeridos}).json()
        ok(aplicado["aplicados"] == len(sugeridos), "Los movimientos sugeridos se aplican")
        estado = aplicado["estado"]
        movidos = [j for j in estado["jugadores_catalogo"] if j["categoria"] in ("3ra", "5ta") and j["apellido"] == "Ascenso"]
        ok(len(movidos) == len(sugeridos), "Los jugadores cambian de categoría")
        ok(all(j["historialCategorias"] and j["historialCategorias"][-1]["motivo"] for j in movidos), "Cada movimiento queda en el historial con su motivo")

        # --- Grupos y cuenta corriente -----------------------------------
        grupo = client.post("/api/grupos", json={"nombre": "Picantes"}).json()
        client.post(f"/api/grupos/{grupo['id']}/miembros", json={"jugadorId": ana["id"]})
        movimiento = client.post(f"/api/grupos/{grupo['id']}/movimientos", json={
            "jugadorId": ana["id"], "productoId": "prod_grip", "cantidad": 2, "precioUnitario": 2000, "entrega": 1000,
        }).json()
        ok(movimiento["estado"] == "parcial" and movimiento["total"] == 4000, "Un pedido con entrega parcial queda en cuenta corriente")
        cuenta = client.get(f"/api/grupos/{grupo['id']}/cuenta").json()
        ok(cuenta["saldoTotal"] == 3000 and cuenta["porJugador"][0]["saldo"] == 3000, "El saldo grupal y por jugador es total − pagos")
        excedido = client.post(f"/api/movimientos/{movimiento['id']}/pagos", json={"monto": 5000})
        ok(excedido.status_code == 400, "Una entrega no puede superar el saldo pendiente")
        pagado = client.post(f"/api/movimientos/{movimiento['id']}/pagos", json={"monto": 3000}).json()
        ok(pagado["estado"] == "pagado" and pagado["pagos"][-1]["monto"] == 3000, "La entrega restante liquida el pedido")
        ok(client.get(f"/api/grupos/{grupo['id']}/cuenta").json()["saldoTotal"] == 0, "El saldo del grupo queda en 0")

        # --- Desafíos -----------------------------------------------------
        desafio = client.post("/api/desafios", json={
            "parejaA": "Ana / Bea", "parejaB": "Carla / Dana", "cancha": "Cancha 3",
            "nivel": "4ta", "fecha": "2026-12-01", "hora": "19:00", "mostrarTV": True,
        }).json()
        ok(desafio["tanteadorEstado"] == "enviado", "Crear un desafío lo envía al tanteador")
        ok(LLAMADAS[-1]["payload"]["court_id"] == 3, "El desafío usa la misma URL global y el número de cancha")
        iniciado = client.post(f"/api/desafios/{desafio['id']}/iniciar").json()
        ok(iniciado["estado"] == "en_juego", "El desafío se puede iniciar")
        auto_desafio = client.post(f"/api/desafios/{desafio['id']}/auto").json()
        ok(auto_desafio["desafio"]["estado"] == "finalizado" and auto_desafio["resumen"] == "6-3, 6-4", "Auto importa el resultado del desafío")
        ok(auto_desafio["desafio"]["ganador"] == "Ana / Bea", "El ganador del desafío se calcula por sets")
        ok(client.post(f"/api/desafios/{desafio['id']}/reset").json()["ok"], "Reset funciona también en desafíos")
        nuevo = client.post("/api/desafios", json={"parejaA": "Ana / Bea", "parejaB": "Carla / Dana", "cancha": "Cancha 1", "fecha": "2026-12-02", "hora": "18:00"}).json()
        resultado = client.post(f"/api/desafios/{nuevo['id']}/resultado", json={"resumen": "4-6, 6-2, 6-3"}).json()
        ok(resultado["estado"] == "finalizado" and resultado["ganador"] == "Ana / Bea" and len(resultado["sets"]) == 3, "El resultado rápido en texto (4-6, 6-2, 6-3) se guarda correctamente")

        # --- Visor config --------------------------------------------------
        estado = client.get("/api/state").json()
        estado["visor_config"]["alcance"] = "seleccionados"
        estado["visor_config"]["torneosSeleccionados"] = [torneos[0]["id"], torneos[1]["id"]]
        client.put("/api/state", json=estado)
        ok(len(client.get("/api/state").json()["visor_config"]["torneosSeleccionados"]) == 2, "La configuración del Visor TV (varios torneos) se persiste")
        estado = client.get("/api/state").json()
        ok(estado["visor_config"]["mostrarEnVivo"] is True, "La pantalla de pelea (partidos en juego) está activa por defecto")
        estado["visor_config"]["fondos"] = {"tabla": {"color": "#112233", "oscurecer": 40}}
        client.put("/api/state", json=estado)
        ok(client.get("/api/state").json()["visor_config"]["fondos"]["tabla"]["color"] == "#112233", "Los fondos por diapositiva se persisten")

        # --- Canjes: puntos, cargas, recompensas y QR ---------------------
        balances = client.get("/api/canje/balances").json()
        ana_balance = next(b for b in balances["balances"] if b["jugador"]["id"] == ana["id"])
        esperado = ana_balance["porPartidos"]
        ok(esperado > 0, "Los puntos por jugar se calculan desde los partidos finalizados")
        carga = client.post("/api/canje/cargas", json={"jugadorId": ana["id"], "puntos": 100, "motivo": "Pago de cuota"}).json()
        ok(carga["puntos"] == 100, "La carga manual de puntos queda registrada")
        sin_motivo_carga = client.post("/api/canje/cargas", json={"jugadorId": ana["id"], "puntos": 50})
        ok(sin_motivo_carga.status_code == 400, "La carga manual exige motivo")
        canje_ok = client.post("/api/canje/canjear", json={"jugadorId": ana["id"], "recompensaId": "rew_grip"})
        ok(canje_ok.status_code == 200 and canje_ok.json()["estado"] == "pendiente", "Se puede canjear una recompensa con saldo suficiente")
        caro = next(j for j in client.get("/api/jugadores").json() if j["apellido"] == "Test" and j["nombre"] == "Carla")
        caro_balance = next(b for b in client.get("/api/canje/balances").json()["balances"] if b["jugador"]["id"] == caro["id"])
        if caro_balance["disponible"] < 300:
            insuficiente = client.post("/api/canje/canjear", json={"jugadorId": caro["id"], "recompensaId": "rew_turno"})
            ok(insuficiente.status_code == 400 and "insuficiente" in insuficiente.json()["detail"].lower(), "No se puede canjear sin saldo suficiente")
        recompensa_nueva = client.post("/api/canje/recompensas", json={"nombre": "Clase gratis", "costo": 500, "tipo": "otro"}).json()
        ok(recompensa_nueva["costo"] == 500, "Se pueden crear recompensas nuevas")
        entregado = client.post(f"/api/canje/canjes/{canje_ok.json()['id']}/estado", json={"estado": "entregado"}).json()
        ok(entregado["estado"] == "entregado", "El canje se puede marcar como entregado")
        qr_res = client.get(f"/api/jugadores/qr/PADCLUB:{ana['id']}").json()
        ok(qr_res["jugador"]["id"] == ana["id"], "El QR del carnet (PADCLUB:<id>) resuelve al jugador")
        ana_fresh = next(j for j in client.get("/api/jugadores").json() if j["id"] == ana["id"])
        qr_socio = client.get(f"/api/jugadores/qr/{ana_fresh['numeroSocio']}").json()
        ok(qr_socio["jugador"]["id"] == ana["id"], "El número de socio también resuelve el QR")
        qr_png = client.get(f"/api/jugadores/{ana['id']}/qr.png")
        ok(qr_png.status_code == 200 and qr_png.headers["content-type"] == "image/png" and qr_png.content[:8] == b"\x89PNG\r\n\x1a\n", "El endpoint de QR devuelve una imagen PNG válida")

        # --- Carnet: diseño y número de socio ------------------------------
        carnet = client.put("/api/club", json={"carnet_design": {"colorPrimario": "#312e81", "validez": "Temporada 2027"}}).json()
        ok(carnet["carnet_design"]["colorPrimario"] == "#312e81" and carnet["carnet_design"]["validez"] == "Temporada 2027", "El diseño del carnet se guarda en la config del club")
        ok(carnet["carnet_design"]["mostrarQR"] is True, "El diseño del carnet conserva los valores por defecto")
        socio = client.put(f"/api/jugadores/{ana['id']}", json={"numeroSocio": "0042", "carnetNotas": "Comisión directiva"}).json()
        ok(socio["numeroSocio"] == "0042" and socio["carnetNotas"] == "Comisión directiva", "El número de socio y la nota del carnet se editan por jugador")

        # --- Histórico: duplas y jugadores ----------------------------------
        duplas = client.get("/api/historico/duplas").json()
        dupla_ana = next(d for d in duplas if set(d["nombres"]) == {"Ana", "Bea"})
        ok(dupla_ana["veces"] >= 1 and dupla_ana["ganados"] >= 1, "El histórico registra que Ana y Bea fueron pareja y ganaron")
        ok(any(d["nombres"][0] == "J1" or d["nombres"][1] == "J1" for d in duplas), "El histórico incluye las duplas del torneo de ascensos")
        jugadores_hist = client.get("/api/historico/jugadores").json()
        ana_hist = next(h for h in jugadores_hist if h["jugador"] and h["jugador"]["id"] == ana["id"])
        ok(ana_hist["partidos"] >= 1 and ana_hist["mejorDupla"] is not None, "El histórico individual suma partidos y mejor dupla")


        # --- Jugadores sin torneos -------------------------------------------
        for t in client.get("/api/torneos").json():
            client.delete(f"/api/torneos/{t['id']}")
        ok(client.get("/api/torneos").json() == [], "Se pueden quedar sin torneos")
        suelto = client.post("/api/jugadores", json={"nombre": "Sin", "apellido": "Torneo", "categoria": "6ta"})
        ok(suelto.status_code == 200 and suelto.json()["categoria"] == "6ta", "Se pueden cargar jugadores aunque no haya torneos")

        # --- Carnet: plantillas guardadas y diseño con caras ---------------
        diseno = {
            "colorPrimario": "#0f172a", "colorSecundario": "#a3e635", "imagenFondo": None,
            "validez": "Temporada 2027", "reglamento": "Regla 1\nRegla 2", "pieReverso": "Gracias",
            "plantilla": "Mi Carnet",
            "caras": {
                "frente": {"elementos": [{"id": "e1", "tipo": "texto", "campo": "nombre", "x": 10, "y": 30, "w": 50, "h": 12, "tamano": 10, "color": "claro"}]},
                "reverso": {"elementos": [{"id": "e2", "tipo": "qr", "x": 70, "y": 20, "w": 16, "h": 26}]},
            },
        }
        guardado = client.put("/api/club/carnet", json={"design": diseno}).json()
        ok(guardado["caras"]["frente"]["elementos"][0]["campo"] == "nombre", "El diseño del carnet con caras editables se guarda")
        sin_caras = client.put("/api/club/carnet", json={"design": {"colorPrimario": "#000000"}})
        ok(sin_caras.status_code == 400, "No se acepta un diseño de carnet sin frente y reverso")
        plantilla = client.post("/api/carnet/plantillas", json={"nombre": "Socios 2027", "design": diseno}).json()
        ok(plantilla["nombre"] == "Socios 2027" and plantilla["design"]["caras"]["reverso"]["elementos"][0]["tipo"] == "qr", "Se guarda una plantilla de carnet completa")
        ok(len(client.get("/api/carnet/plantillas").json()) == 1, "Las plantillas de carnet se listan")
        reemplazo = client.post("/api/carnet/plantillas", json={"nombre": "Socios 2027", "design": diseno}).json()
        ok(len(client.get("/api/carnet/plantillas").json()) == 1 and reemplazo["nombre"] == "Socios 2027", "Guardar con el mismo nombre reemplaza la plantilla")
        ok(client.post("/api/carnet/plantillas", json={"nombre": "", "design": diseno}).status_code == 400, "La plantilla exige nombre")
        ok(client.delete(f"/api/carnet/plantillas/{reemplazo['id']}").json()["ok"], "La plantilla se puede eliminar")
        ok(client.get("/api/carnet/plantillas").json() == [], "Las plantillas eliminadas ya no aparecen")

        # --- Interfaz web servida en / y /visor ---------------------------
        raiz = client.get("/")
        ok(raiz.status_code == 200 and "text/html" in raiz.headers.get("content-type", "") and "VISOR" in raiz.text, "GET / sirve la interfaz HTML completa")
        visor = client.get("/visor")
        ok(visor.status_code == 200 and "text/html" in visor.headers.get("content-type", ""), "GET /visor sirve la interfaz HTML completa")

    print(f"OK · {COMPROBACIONES} comprobaciones superadas")


if __name__ == "__main__":
    main_test()
