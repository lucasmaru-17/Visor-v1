# Visor de Pádel · Backend Python (FastAPI)

Versión Python del sistema completo (gestor + visor TV). Reemplaza al
`Servidor.py` del repo original y suma todo lo que fuimos agregando:
identidad del club, jugadores con ficha completa, ranking con ascensos y
descensos, desafíos, grupos con cuenta corriente y configuración del Visor TV.

## Cómo correrlo

```bash
cd python
python3 -m venv .venv && source .venv/bin/activate   # opcional
pip install -r requirements.txt
python main.py          # http://localhost:3000
```

- API interactiva (Swagger): http://localhost:3000/docs
- Estado actual (JSON): http://localhost:3000/api/state
- Salud: http://localhost:3000/api/health

Los datos se guardan en `python/data/data.json` (escritura atómica). FastAPI
sirve la interfaz web en `/` buscando primero `../dist/index.html` (si compilaste
cambios nuevos con `npm run build`) y luego la copia incluida en
`python/static/index.html`, así funciona directo apenas ejecutás `python main.py`
sin necesidad de correr nada más.

## Estructura

| Archivo | Responsabilidad |
| --- | --- |
| `main.py` | API FastAPI (todos los endpoints), WebSocket `/ws` y servido del frontend. |
| `storage.py` | Persistencia JSON (`data/data.json`) y normalización del estado. |
| `logic.py` | Ranking individual, ascensos/descensos, cuenta corriente, resultados. |
| `tanteador.py` | Cliente del tanteador externo (`/api/state`, `/api/press`). |
| `static/index.html` | Interfaz web lista para servir en `/` aunque no se haya corrido `npm run build`. |

## Reglas de negocio

### Ranking individual
- **Puntos base** = 100 × partidos ganados + 10 × partidos jugados + 25 ×
  (sets a favor − sets en contra) + 2 × (games a favor − games en contra).
- **Ajustes manuales**: se suman o restan con un **motivo obligatorio**; el
  detalle se consulta en `GET /api/ranking/jugador/{id}/explicacion`.
- **Elegibilidad**: 3 partidos finalizados como mínimo.
- **Ascenso**: primeros del ranking con ≥ 55 % de victorias o +15 % sobre el
  promedio → suben una categoría.
- **Descenso**: últimos con ≤ 45 % de victorias o −15 % bajo el promedio → bajan
  una categoría.
- Escala: 8va → 7ma → 6ta → 5ta → 4ta → 3ra → 2da → 1ra (1ra es la máxima).

### Jugadores y apodo
- Se pueden cargar jugadores aunque no exista ningún torneo.
- Cada jugador tiene `usarApodo`: si está activo (y tiene apodo), el apodo reemplaza a
  nombre y apellido en parejas, tablas, resultados, visor TV y tanteador. El nombre de cada
  pareja se recalcula automáticamente al guardar.

### Tanteador (global para todo el sistema)
La URL se guarda en `club.tanteador_url` y se copia a todos los torneos.

- Al tanteador **solo se envía el nombre** de cada jugador (o el apodo si está activo), nunca
  "nombre apellido".
- Al poner un partido en juego (o iniciar un desafío) primero se **reinicia el marcador a 0**
  (`POST /api/press`) y después se envían los nombres (`POST /api/state`).

- Pasar un partido a `en_juego` (o cambiar cancha / invertir lados) envía
  `POST {url}/api/state` con `court_id`, `name-t1p1..name-t2p2` e
  `invertir_tanteador`.
- `POST /api/torneos/{tid}/partidos/{pid}/auto` lee `GET /api/state?court=N`
  y guarda el resultado final (valida sets y lados invertidos).
- `POST /api/torneos/{tid}/partidos/{pid}/reset` envía `POST /api/press`.
- Los desafíos usan exactamente el mismo protocolo.

### Canjes
- Se gana puntos jugando: `puntosPorPartido` (default 10) por partido finalizado y
  `puntosPorVictoria` (default 25) extra por victoria, en torneos y desafíos.
- Cargas manuales con motivo obligatorio (típicamente al escanear el QR del carnet).
- Canjes por recompensa (turnos, descuentos, productos): validan saldo y pasan por
  `pendiente → entregado` (o `cancelado`, que devuelve los puntos).

### Carnet
- **Editor por coordenadas:** cada cara (`frente`, `reverso`) es una lista de elementos
  (`texto`, `etiqueta`, `foto`, `qr`, `logo`, `barra`) con posición y tamaño en % de la
  tarjeta, tamaño de letra, colores, alineación, negrita/cursiva/mayúsculas, orden de capas
  y visibilidad. Se acomodan arrastrando en el lienzo (y con las flechas del teclado).
- **Plantillas:** 4 integradas (Clásico, Moderno, Neón, Minimal) + plantillas propias que
  el club guarda en `carnet_plantillas` (nombre + diseño completo).
- **Mismo renderizador para todo:** la vista previa del editor, el PNG que se descarga y la
  impresión a tamaño real CR80 (85,6 × 54 mm) se dibujan con la misma función de canvas,
  por lo que el resultado impreso es idéntico a lo que se ve en pantalla.
- Cada socio tiene un `numeroSocio` correlativo y un QR único `PADCLUB:<id>`.
- El mismo QR se usa en Canjes: escanearlo abre la ficha de puntos del socio.

### Histórico
- Duplas: todas las combinaciones de 2 jugadores (fijas o no) en torneos y desafíos,
  con veces que fueron pareja, ganados/perdidos, rendimiento, torneos y última vez.
- Jugadores: partidos totales, victorias, desafíos, mejor dupla y dupla más frecuente.

### Grupos de pádel
- Catálogo de productos con precio centralizado; cada pedido guarda su precio.
- Pedido imputado a un jugador: total = cantidad × precio unitario.
- Entrega inicial y entregas parciales: `saldo = total − pagos`.
- `pendiente` → `parcial` (cuenta corriente) → `pagado`.
- Liquidar por movimiento o por jugador (`/api/grupos/{gid}/liquidar/{jid}`).

## Endpoints principales

| Método y ruta | Descripción |
| --- | --- |
| `GET /api/state`, `PUT /api/state` | Estado completo (espejo JSON). |
| `GET/PUT /api/club` | Identidad, logo, título/subtítulo y URL global del tanteador. |
| `GET/POST /api/torneos`, `DELETE /api/torneos/{id}` | Alta, listado y borrado de torneos. |
| `POST /api/torneos/{id}/activar` | Marca el torneo activo. |
| `PUT /api/torneos/{id}/configuracion` | Puntos, colores, sponsors, etc. |
| `GET/POST /api/jugadores`, `PUT/DELETE /api/jugadores/{id}` | Catálogo global (nombre y apellido obligatorios). |
| `GET /api/ranking/{categoria}` | Ranking por categoría con estado de ascenso/descenso. |
| `POST/DELETE /api/ranking/ajustes` | Puntos manuales con motivo obligatorio. |
| `GET /api/ranking/movimientos/sugeridos`, `POST /api/ranking/aplicar` | Sugerencias y aplicación de ascensos/descensos. |
| `PUT /api/torneos/{tid}/partidos/{pid}` | Actualiza un partido y sincroniza el tanteador si pasa a `en_juego`. |
| `POST .../partidos/{pid}/en-juego`, `/invertir`, `/auto`, `/reset` | Acciones de tanteador. |
| `GET/POST /api/desafios`, `PUT/DELETE /api/desafios/{id}` | Desafíos fuera de torneo. |
| `POST /api/desafios/{id}/iniciar`, `/invertir`, `/auto`, `/reset`, `/resultado`, `PUT .../tv` | Flujo completo del desafío. |
| `POST /api/tanteador/sync`, `GET /api/tanteador/state?court=N`, `POST /api/tanteador/reset` | Acceso directo al tanteador. |
| `GET/POST /api/productos`, `PUT/DELETE /api/productos/{id}` | Catálogo de productos. |
| `GET/POST /api/grupos`, `PUT/DELETE /api/grupos/{id}` | Grupos de pádel. |
| `GET /api/grupos/{id}/cuenta` | Saldo grupal, desglose por jugador e historial. |
| `POST /api/grupos/{id}/movimientos` | Nuevo pedido. |
| `POST /api/movimientos/{id}/pagos`, `/liquidar` | Entrega parcial / pago total. |
| `POST /api/grupos/{gid}/liquidar/{jugadorId}` | Liquidar todo el saldo de un jugador. |
| `GET /api/canje/balances` | Saldo de puntos de cada socio (jugados + cargas − canjes). |
| `POST /api/canje/cargas` | Carga manual de puntos (motivo obligatorio). |
| `POST /api/canje/canjear` | Canjear una recompensa (valida saldo). |
| `GET/POST/PUT/DELETE /api/canje/recompensas[…]` | Catálogo de recompensas. |
| `GET /api/carnet/plantillas` | Plantillas de carnet guardadas por el club. |
| `POST /api/carnet/plantillas` | Guarda una plantilla completa (colores + frente + reverso). |
| `DELETE /api/carnet/plantillas/{id}` | Elimina una plantilla guardada. |
| `PUT /api/club/carnet` | Reemplaza el diseño del carnet (caras frente y reverso). |
| `POST /api/canje/canjes/{id}/estado` | Marcar canje como entregado o cancelado. |
| `GET /api/jugadores/qr/{codigo}` | Resolver un QR escaneado (`PADCLUB:<id>` o N° de socio). |
| `GET /api/jugadores/{id}/qr.png` | Imagen PNG del QR único del jugador (requiere `qrcode[pil]`). |
| `GET /api/historico/duplas` | Análisis de todas las duplas (veces pareja, ganados, torneos). |
| `GET /api/historico/jugadores` | Análisis individual (mejor dupla, dupla frecuente, desafíos). |

## Integración con la app React

La interfaz (build de Vite en `../dist`) detecta el backend al cargar:

1. Hace `GET /api/state`. Si responde JSON válido, trabaja en **modo Python**:
   guarda cada cambio con `PUT /api/state` (debounce de 500 ms) y la pestaña del
   Visor TV consulta el estado cada 4 s.
2. Si no hay backend, sigue funcionando en **modo local** con `localStorage`.

El indicador del menú lateral muestra `Python FastAPI` o `Modo local`.

## Módulos de gestión del club (nuevos)

`storage.py → normalizar_estado()` persiste además:

- **Reservas y clases**: `reservas`, `turnos_fijos`, `clases`, `clase_alumnos`, `clase_pagos` y `profesores`
  (nombre, teléfono, niveles, `precioHora`, porcentaje, activo, notas).
- **Plata**: `caja`, `cierres_caja`, `stock`, `stock_movimientos`, `cuotas` y `cuotas_config`
  (`{ monto, diaVencimiento }`).
- **Competencia**: `escalera` (`{ orden, maxSalto, retos }`), `circuito`, `cierres_torneo`.

`visor_config` guarda también `animacion` (transición de diapositivas), `animacionPelea`
(estilo de la pantalla de pelea: `clasica`, `fuego`, `hielo`, `neon`, `rayos`, `cosmos`, `retro`,
`glitch`, `oro`, `torneo`) y `cartelera` (promos, avisos y sponsors). El valor de `animacionPelea`
se guarda tal cual llega y el frontend lo resuelve: cada estilo es un layout completo distinto
(póster, cristal, arcade, transmisión, órbita, synthwave, señal, gala y estadio) y no solo un fondo.

`POST /api/torneos` acepta `formato: "americano"` además de `liga`, `zonas`, `eliminatoria`,
`zonas_eliminatoria` e `interclub`. Los partidos del americano se guardan con `fase: "americano"`,
`ronda: "Ronda N"` y las parejas rotativas en `pareja_a_label` / `pareja_b_label`.

El frontend compilado se sirve desde `python/static/index.html`: después de `npm run build` en la raíz,
copiá `dist/index.html` a `python/static/index.html`.
