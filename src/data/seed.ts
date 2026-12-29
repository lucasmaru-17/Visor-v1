import type { AppData, Torneo, VisorConfig } from "../lib/logic";
import type {
  Cartel, CierreCaja, CierreTorneo, Clase, ClaseAlumno, CuotaSocio, EscaleraConfig,
  MovimientoCaja, MovimientoStock, PagoClase, Pedido, Profesor, Reserva, StockItem, TurnoFijo,
} from "../lib/tipos";

const J = (id: string, nombre: string, apellido = "", categoria = "", genero = "", posicion = "") => ({ id, nombre, apellido, categoria, genero, posicion, foto: null as string | null });

/** Teléfonos demo: la mayoría tiene WhatsApp y uno de cada cuatro queda sin número a propósito. */
const conTelefono = <T extends { id: string }>(lista: T[], prefijo: string) => lista.map((j, i) => ({ ...j, telefono: i % 4 === 3 ? "" : `${prefijo}${String(i + 1).padStart(2, "0")}` }));

export const jugadoresDamas = conTelefono([
  J("jug_1", "Gaby", "", "4ta", "F", "Derecha"), J("jug_2", "Caro", "", "4ta", "F", "Izquierda"),
  J("jug_3", "Thiara", "", "3ra", "F", "Derecha"), J("jug_4", "Eli", "", "3ra", "F", "Izquierda"),
  J("jug_5", "Meli", "", "5ta", "F", "Derecha"), J("jug_6", "Ori", "", "5ta", "F", "Izquierda"),
  J("jug_7", "Caty", "", "4ta", "F", "Derecha"), J("jug_8", "Mariana", "", "4ta", "F", "Izquierda"),
  J("jug_9", "Yami", "", "3ra", "F", "Derecha"), J("jug_10", "Ruth", "", "3ra", "F", "Izquierda"),], "11 5555-01");

export const catalogoExtra = conTelefono([
  J("jug_11", "Lucas", "Maru", "3ra", "M", "Derecha"), J("jug_12", "Santi", "Pérez", "3ra", "M", "Izquierda"),
  J("jug_13", "Martín", "Gómez", "4ta", "M", "Derecha"), J("jug_14", "Julián", "Ríos", "4ta", "M", "Izquierda"),
  J("jug_15", "Agus", "Fernández", "2da", "F", "Derecha"), J("jug_16", "Sofi", "Luna", "2da", "F", "Izquierda"),
  J("jug_17", "Pablo", "Díaz", "5ta", "M", "Derecha"), J("jug_18", "Nico", "Sosa", "5ta", "M", "Izquierda"),
  J("jug_19", "Vale", "Torres", "4ta", "F", "Derecha"), J("jug_20", "Lau", "Méndez", "4ta", "F", "Izquierda"),], "11 5555-02");

function torneoDamas(): Torneo {
  const parejas = [
    { id: "pareja_1", jugador1: "Gaby", jugador2: "Caro" },
    { id: "pareja_2", jugador1: "Thiara", jugador2: "Eli" },
    { id: "pareja_3", jugador1: "Meli", jugador2: "Ori" },
    { id: "pareja_4", jugador1: "Caty", jugador2: "Mariana" },
    { id: "pareja_5", jugador1: "Yami", jugador2: "Ruth" },
  ].map((p) => ({ ...p, nombre: `${p.jugador1} / ${p.jugador2}`, puntos: 0, pj: 0, pg: 0, pp: 0, sets_favor: 0, sets_contra: 0, games_favor: 0, games_contra: 0, racha: 0 }));

  const mk = (a: string, b: string, horario: string, cancha: string, ga: number, gb: number, estado: "finalizado" | "en_juego" | "pendiente" = "finalizado", id = ""): any => ({
    id: id || `partido_${Math.random().toString(36).slice(2, 8)}`, pareja_a: a, pareja_b: b, horario, cancha, mejor_de: 1,
    sets: estado === "pendiente" ? [] : [{ set: 1, games_a: ga, games_b: gb }],
    ganador: estado === "finalizado" ? (ga > gb ? a : b) : null, estado, fase: "liga",
  });

  const partidos = [
    mk("pareja_1", "pareja_2", "2026-11-29T16:30", "Maipu Padel", 4, 1, "finalizado", "partido_1"),
    mk("pareja_1", "pareja_3", "2026-11-29T17:20", "Maipu Padel", 4, 1, "finalizado", "partido_2"),
    mk("pareja_1", "pareja_4", "2026-11-29T18:10", "Cancha 1", 4, 1, "finalizado", "partido_3"),
    mk("pareja_1", "pareja_5", "2026-11-29T19:00", "Cancha 1", 2, 4, "finalizado", "partido_4"),
    mk("pareja_2", "pareja_3", "2026-11-29T16:57", "Maipu Padel", 4, 1, "finalizado", "partido_5"),
    mk("pareja_2", "pareja_4", "2026-11-29T17:50", "Maipu Padel", 4, 2, "finalizado", "partido_6"),
    mk("pareja_2", "pareja_5", "2026-11-29T19:40", "Maipu Padel", 2, 4, "finalizado", "partido_7"),
    mk("pareja_3", "pareja_4", "2026-11-29T19:10", "Maipu Padel", 0, 4, "finalizado", "partido_8"),
    mk("pareja_3", "pareja_5", "2026-11-29T18:20", "Cancha 1", 2, 4, "finalizado", "partido_9"),
    mk("pareja_4", "pareja_5", "2026-11-29T20:30", "Cancha 1", 0, 0, "en_juego", "partido_10"),
  ];

  return {
    id: "torneo_1_1795965933", nombre: "Encuentro Damas", activo: true, formato: "liga", zonas: [], bracket: null,
    configuracion: { sistema_puntos: "3_0", mostrar_fotos: true, mostrar_fotos_encuentro: false, modo_visor: "rotacion", segundos_diapositiva: 6, colores: { primario: "#0044ff", secundario: "#16a718" }, sponsors: ["Maipu Padel", "Padel Pro Shop", "Café Aroma"], byes_modo: "cabezas_serie", tercer_puesto: false, tanteador_url: "http://localhost:8000" },
    logo: null, jugadores: jugadoresDamas, parejas, partidos, fotos_encuentro: [],
    amistosos: [
      { id: "am_1", titulo: "Amistoso sábado", fecha: "2026-12-05T18:00", cancha: "Cancha 2", jugadores: ["Gaby", "Thiara", "Caty", "Yami"], estado: "confirmado" },
      { id: "am_2", titulo: "Práctica mixta", fecha: "2026-12-06T11:00", cancha: "Cancha 1", jugadores: ["Lucas", "Agus", "Santi", "Sofi"], estado: "pendiente" },
    ],
  };
}

function torneoMixto(): Torneo {
  const jugadores = [catalogoExtra[0], catalogoExtra[1], catalogoExtra[4], catalogoExtra[5], catalogoExtra[2], catalogoExtra[3]];
  const parejas = [
    { id: "pareja_m1", jugador1: "Lucas", jugador2: "Agus" }, { id: "pareja_m2", jugador1: "Santi", jugador2: "Sofi" }, { id: "pareja_m3", jugador1: "Martín", jugador2: "Julián" },
  ].map((p) => ({ ...p, nombre: `${p.jugador1} / ${p.jugador2}`, puntos: 0, pj: 0, pg: 0, pp: 0, sets_favor: 0, sets_contra: 0, games_favor: 0, games_contra: 0, racha: 0 }));
  return {
    id: "torneo_mixto_2", nombre: "Mixto Verano 2026", activo: false, formato: "eliminatoria", zonas: [], bracket: null,
    configuracion: { sistema_puntos: "3_1", mostrar_fotos: true, mostrar_fotos_encuentro: true, modo_visor: "rotacion", segundos_diapositiva: 8, colores: { primario: "#1e3a8a", secundario: "#fbbf24" }, sponsors: ["Club Central"], byes_modo: "cabezas_serie", tercer_puesto: true, tanteador_url: "" },
    logo: null, jugadores, parejas, partidos: [], fotos_encuentro: [], amistosos: [],
  };
}

function torneoCaballeros(): Torneo {
  const jugadores = [catalogoExtra[0], catalogoExtra[1], catalogoExtra[2], catalogoExtra[3], catalogoExtra[6], catalogoExtra[7]];
  const parejas = [
    { id: "pareja_c1", jugador1: "Lucas", jugador2: "Santi" }, { id: "pareja_c2", jugador1: "Martín", jugador2: "Julián" }, { id: "pareja_c3", jugador1: "Pablo", jugador2: "Nico" },
  ].map((p) => ({ ...p, nombre: `${p.jugador1} / ${p.jugador2}`, puntos: 0, pj: 0, pg: 0, pp: 0, sets_favor: 0, sets_contra: 0, games_favor: 0, games_contra: 0, racha: 0 }));
  return {
    id: "torneo_cab_3", nombre: "Liga Caballeros 2026", activo: false, formato: "zonas", zonas: [{ id: "zona_a", nombre: "Zona A", parejas: ["pareja_c1", "pareja_c2"] }, { id: "zona_b", nombre: "Zona B", parejas: ["pareja_c3"] }], bracket: null,
    configuracion: { sistema_puntos: "2_1", mostrar_fotos: true, mostrar_fotos_encuentro: false, modo_visor: "rotacion", segundos_diapositiva: 10, colores: { primario: "#0f766e", secundario: "#fbbf24" }, sponsors: [], byes_modo: "cabezas_serie", tercer_puesto: false, tanteador_url: "" },
    logo: null, jugadores, parejas, partidos: [], fotos_encuentro: [], amistosos: [],
  };
}

export function seedData(): AppData {
  return {
    club: { nombre: "Mi Club de Pádel", logo: null, ciudad: "Maipu Padel", titulo: "VISOR", subtitulo: "Torneos de Pádel", tanteador_url: "http://localhost:8000" },
    clubes: ["Maipu Padel", "Club Central", "Padel Norte"],
    jugadores_catalogo: [...jugadoresDamas, ...catalogoExtra],
    torneos: [torneoDamas(), torneoMixto(), torneoCaballeros()],
    estadisticas: {},
    ajustes_ranking: [],
    desafios: [
      {
        id: "desafio_demo_1", fecha: "2026-11-29", hora: "20:30", cancha: "Cancha 1", nivel: "4ta", modo: "parejas",
        parejaA: "Caty / Mariana", parejaB: "Yami / Ruth", jugadoresA: ["Caty", "Mariana"], jugadoresB: ["Yami", "Ruth"],
        estado: "en_juego", sets: [{ set: 1, games_a: 3, games_b: 2 }], ganador: null, mostrarTV: true, invertido: false,
        tanteadorEstado: "simulado", tanteadorMensaje: "Desafío en vivo en Cancha 1.", ultimoEnvio: "2026-11-29T20:30:00.000Z",
      },
      {
        id: "desafio_demo_2", fecha: "2026-11-29", hora: "18:10", cancha: "Maipu Padel", nivel: "Libre", modo: "individuales",
        parejaA: "Gaby / Caro", parejaB: "Thiara / Eli", jugadoresA: ["Gaby", "Caro"], jugadoresB: ["Thiara", "Eli"],
        estado: "finalizado", sets: [{ set: 1, games_a: 4, games_b: 1 }], ganador: "Gaby / Caro", mostrarTV: false, invertido: false,
        tanteadorEstado: "simulado", tanteadorMensaje: "Marcador final guardado.", ultimoEnvio: "2026-11-29T18:10:00.000Z",
      },
    ],
    productos: [
      { id: "prod_grip", nombre: "Grip (unidad)", precio: 2000 },
      { id: "prod_pelotas", nombre: "Tubo de pelotas", precio: 5000 },
      { id: "prod_pala", nombre: "Alquiler de pala", precio: 3000 },
      { id: "prod_cancha", nombre: "Hora de cancha (extra)", precio: 10000 },
    ],
    grupos: [
      { id: "grupo_picantes", nombre: "Picantes", miembros: ["jug_11", "jug_13", "jug_14", "jug_17"], creado: "2026-11-01T00:00:00.000Z" },
    ],
    // ===== Datos demo de los módulos de gestión del club (turnos, clases, caja, stock, cuotas) =====
    ...(() => {
      const iso = (offset: number) => { const x = new Date(); x.setDate(x.getDate() + offset); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
      const dia = (f: string) => new Date(`${f}T12:00:00`).getDay();
      const mes = (offset = 0) => { const x = new Date(); x.setMonth(x.getMonth() + offset); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };
      const mesActual = mes();
      const AYER = iso(-1), HOY = iso(0), MANANA = iso(1), PASADO = iso(2);
      const reservas: Reserva[] = [
        { id: "res_demo_1", fecha: AYER, inicio: "18:00", fin: "19:00", cancha: "Cancha 1", tipo: "suelto", jugadores: ["Pablo Díaz", "Nico Sosa"], estado: "jugada", monto: 12000, senia: 0, metodo: "Efectivo" },
        { id: "res_demo_2", fecha: HOY, inicio: "18:00", fin: "19:00", cancha: "Cancha 1", tipo: "suelto", jugadores: ["Gaby", "Caro"], telefono: "11 5555-0101", estado: "confirmada", monto: 12000, senia: 4000, metodo: "Efectivo" },
        { id: "res_demo_3", fecha: HOY, inicio: "19:00", fin: "20:00", cancha: "Cancha 2", tipo: "suelto", jugadores: ["Lucas Maru", "Santi Pérez"], estado: "pendiente", monto: 12000 },
        { id: "res_demo_4", fecha: HOY, inicio: "20:00", fin: "21:00", cancha: "Cancha 1", tipo: "suelto", jugadores: ["Caty", "Mariana"], estado: "confirmada", monto: 12000, senia: 4000, metodo: "Mercado Pago" },
        { id: "res_demo_5", fecha: MANANA, inicio: "18:00", fin: "19:00", cancha: "Cancha 1", tipo: "fijo", jugadores: ["Thiara", "Eli"], estado: "confirmada", monto: 12000, fijoId: "fijo_demo_1" },
        { id: "res_demo_6", fecha: PASADO, inicio: "19:00", fin: "20:00", cancha: "Cancha 3", tipo: "suelto", jugadores: ["Meli", "Ori"], estado: "pendiente", monto: 12000 },
        { id: "res_demo_7", fecha: MANANA, inicio: "20:00", fin: "21:00", cancha: "Cancha 2", tipo: "suelto", jugadores: ["Yami", "Ruth"], estado: "confirmada", monto: 12000, senia: 0 },
      ];
      const turnos_fijos: TurnoFijo[] = [
        { id: "fijo_demo_1", dia: dia(MANANA), inicio: "18:00", fin: "19:00", cancha: "Cancha 1", jugadores: ["Thiara", "Eli"], activo: true, nota: "Turno fijo semanal de las chicas" },
      ];
      const profesores: Profesor[] = [
        { id: "profe_demo_1", nombre: "Santi Pérez", telefono: "11 5555-0111", niveles: ["4ta", "3ra", "Libre"], precioHora: 18000, porcentaje: 55, activo: true, notas: "Disponible martes y jueves a la tarde" },
        { id: "profe_demo_2", nombre: "Agus Fernández", telefono: "11 5555-0122", niveles: ["Iniciación", "8va", "7ma", "Damas"], precioHora: 15000, porcentaje: 50, activo: true, notas: "Escuelita de damas y menores" },
        { id: "profe_demo_3", nombre: "Martín Gómez", telefono: "", niveles: ["6ta", "5ta"], precioHora: 14000, porcentaje: 50, activo: true, notas: "Clases particulares a coordinar" },
      ];
      const clases: Clase[] = [
        { id: "clase_demo_1", nombre: "Escuelita 4ta", profesor: "Santi Pérez", profesorId: "profe_demo_1", nivel: "4ta", dia: 2, inicio: "18:00", fin: "19:00", cancha: "Cancha 2", cupo: 4, precio: 12000, activo: true, notas: "Trabajo de pared y bandeja" },
        { id: "clase_demo_2", nombre: "Damas iniciación", profesor: "Agus Fernández", profesorId: "profe_demo_2", nivel: "Iniciación", dia: 4, inicio: "19:00", fin: "20:00", cancha: "Cancha 3", cupo: 6, precio: 10000, activo: true },
        { id: "clase_demo_3", nombre: "Particulares 5ta/6ta", profesor: "Martín Gómez", profesorId: "profe_demo_3", nivel: "5ta", dia: 6, inicio: "10:00", fin: "11:00", cancha: "Cancha 1", cupo: 2, precio: 14000, activo: true },
      ];
      const clase_alumnos: ClaseAlumno[] = [
        { id: "ca_demo_1", claseId: "clase_demo_1", jugadorId: "jug_1", desde: iso(-20) },
        { id: "ca_demo_2", claseId: "clase_demo_1", jugadorId: "jug_2", desde: iso(-20) },
        { id: "ca_demo_3", claseId: "clase_demo_1", jugadorId: "jug_5", desde: iso(-12) },
        { id: "ca_demo_4", claseId: "clase_demo_1", jugadorId: "jug_6", desde: iso(-12) },
        { id: "ca_demo_5", claseId: "clase_demo_2", jugadorId: "jug_7", desde: iso(-8) },
        { id: "ca_demo_6", claseId: "clase_demo_2", jugadorId: "jug_8", desde: iso(-8) },
        { id: "ca_demo_7", claseId: "clase_demo_2", jugadorId: "jug_9", desde: iso(-8) },
        { id: "ca_demo_8", claseId: "clase_demo_2", jugadorId: "jug_10", desde: iso(-8) },
      ];
      const clase_pagos: PagoClase[] = [
        { id: "pc_demo_1", claseId: "clase_demo_1", jugadorId: "jug_1", mes: mesActual, monto: 12000, fecha: new Date().toISOString(), metodo: "Efectivo" },
        { id: "pc_demo_2", claseId: "clase_demo_2", jugadorId: "jug_7", mes: mesActual, monto: 10000, fecha: new Date().toISOString(), metodo: "Transferencia" },
      ];
      const caja: MovimientoCaja[] = [
        { id: "caja_demo_1", fecha: HOY, tipo: "ingreso", concepto: "Seña turno Cancha 1 18:00", categoria: "Turnos", monto: 4000, metodo: "Efectivo", origen: "reserva", ref: "res_demo_2" },
        { id: "caja_demo_2", fecha: HOY, tipo: "ingreso", concepto: "Seña turno Cancha 1 20:00", categoria: "Turnos", monto: 4000, metodo: "Mercado Pago", origen: "reserva", ref: "res_demo_4" },
        { id: "caja_demo_3", fecha: HOY, tipo: "ingreso", concepto: "Cuota clase Escuelita 4ta", categoria: "Clases", monto: 12000, metodo: "Efectivo", origen: "clase", ref: "pc_demo_1" },
        { id: "caja_demo_4", fecha: HOY, tipo: "ingreso", concepto: "Tubo de pelotas x2 · Lucas Maru", categoria: "Stock", monto: 10000, metodo: "Efectivo", origen: "stock", ref: "stock_demo_pelotas" },
        { id: "caja_demo_5", fecha: AYER, tipo: "ingreso", concepto: "Turno Cancha 1 18:00", categoria: "Turnos", monto: 12000, metodo: "Efectivo", origen: "reserva", ref: "res_demo_1" },
        { id: "caja_demo_6", fecha: AYER, tipo: "egreso", concepto: "Luz y agua del club", categoria: "Servicios", monto: 28000, metodo: "Transferencia", origen: "manual" },
        { id: "caja_demo_7", fecha: PASADO, tipo: "egreso", concepto: "Sueldos profesores", categoria: "Sueldos", monto: 45000, metodo: "Transferencia", origen: "manual" },
        { id: "caja_demo_8", fecha: iso(-5), tipo: "ingreso", concepto: "Cuotas socios (mes anterior)", categoria: "Cuotas", monto: 150000, metodo: "Transferencia", origen: "manual" },
        { id: "caja_demo_9", fecha: iso(-8), tipo: "ingreso", concepto: "Inscripciones torneo", categoria: "Torneos", monto: 40000, metodo: "Efectivo", origen: "manual" },
        { id: "caja_demo_10", fecha: iso(-5), tipo: "egreso", concepto: "Compra de pelotas y grips", categoria: "Compras de stock", monto: 32000, metodo: "Efectivo", origen: "manual" },
      ];
      const cierres_caja: CierreCaja[] = [
        { id: "cierre_demo_1", fecha: iso(-3), saldoInicial: 50000, ingresos: 30000, egresos: 10000, esperado: 70000, contado: 69500, diferencia: -500, notas: "Faltó vuelto de un turno", creado: new Date().toISOString() },
      ];
      const stock: StockItem[] = [
        { id: "stock_demo_pelotas", nombre: "Tubo de pelotas", categoria: "Pelotas", cantidad: 18, minimo: 6, precio: 5000, productoId: "prod_pelotas", activo: true },
        { id: "stock_demo_grip", nombre: "Grip (unidad)", categoria: "Accesorios", cantidad: 4, minimo: 5, precio: 2000, productoId: "prod_grip", activo: true },
        { id: "stock_demo_pala", nombre: "Alquiler de pala", categoria: "Alquileres", cantidad: 6, minimo: 2, precio: 3000, productoId: "prod_pala", activo: true },
        { id: "stock_demo_agua", nombre: "Agua mineral", categoria: "Bebidas", cantidad: 24, minimo: 12, precio: 1500, productoId: null, activo: true },
        { id: "stock_demo_pelota", nombre: "Pelota suelta", categoria: "Pelotas", cantidad: 3, minimo: 10, precio: 1200, productoId: null, activo: true },
      ];
      const stock_movimientos: MovimientoStock[] = [
        { id: "sm_demo_1", itemId: "stock_demo_pelotas", fecha: new Date().toISOString(), tipo: "venta", cantidad: 2, motivo: "Venta a Lucas Maru" },
        { id: "sm_demo_2", itemId: "stock_demo_grip", fecha: new Date().toISOString(), tipo: "canje", cantidad: 1, motivo: "Canje de puntos: Grip de regalo" },
        { id: "sm_demo_3", itemId: "stock_demo_agua", fecha: `${AYER}T12:00:00.000Z`, tipo: "venta", cantidad: 3, motivo: "Venta en cantina" },
      ];
      const cuotas: CuotaSocio[] = [];
      const anterior = mes(-1);
      [...jugadoresDamas, ...catalogoExtra].forEach((j, i) => {
        cuotas.push({ id: `cuota_${anterior}_${j.id}`, jugadorId: j.id, mes: anterior, monto: 15000, vencimiento: `${anterior}-10`, estado: "pagada", fechaPago: `${anterior}-08T10:00:00.000Z`, metodo: "Transferencia" });
        const pago = i % 3 === 0;
        cuotas.push({ id: `cuota_${mesActual}_${j.id}`, jugadorId: j.id, mes: mesActual, monto: 15000, vencimiento: `${mesActual}-10`, estado: pago ? "pagada" : "pendiente", ...(pago ? { fechaPago: `${mesActual}-05T10:00:00.000Z`, metodo: "Efectivo" } : {}) });
      });
      const escalera: EscaleraConfig = {
        orden: ["jug_3", "jug_1", "jug_9", "jug_5", "jug_2", "jug_7", "jug_10"],
        maxSalto: 2,
        retos: [{ id: "reto_demo_1", retador: "jug_9", retado: "jug_1", fecha: AYER, estado: "pendiente" }],
      };
      const cierres_torneo: CierreTorneo[] = [];
      const cartelera: Cartel[] = [
        { id: "cartel_demo_1", tipo: "promo", titulo: "2x1 en turnos de día", texto: "De lunes a viernes de 9 a 17 h. Consultá disponibilidad en recepción.", imagen: null, video: null, activo: true },
        { id: "cartel_demo_2", tipo: "aviso", titulo: "Americano del viernes", texto: "Inscripciones abiertas en recepción. Cupo limitado a 16 jugadores.", imagen: null, video: null, activo: true },
        { id: "cartel_demo_3", tipo: "sponsor", titulo: "Padel Store", texto: "Sponsor oficial del club · 10% de descuento presentando el carnet.", imagen: null, video: null, activo: true },
      ];
      const visor_config: VisorConfig = {
        alcance: "activo", torneosSeleccionados: [], diapositivas: ["portada", "tabla", "resultados", "proximos", "parejas", "cartelera", "ranking"], categoriasRanking: ["3ra", "4ta"],
        segundos: 8, mostrarFotos: true, mostrarSponsors: true, mostrarReloj: true, rotacionAutomatica: true, mostrarEnVivo: true, fondos: {}, animacion: "deslizar", animacionPelea: "clasica", cartelera,
      };
      const pedidos: Pedido[] = [
        {
          id: "ped_demo_1", creado: new Date(Date.now() - 4 * 60000).toISOString(), fecha: HOY,
          hora: new Date(Date.now() - 4 * 60000).toTimeString().slice(0, 5),
          cancha: "Cancha 2", cliente: "Lucas Maru", telefono: "11 5555-0102", socioId: "jug_2",
          items: [
            { itemId: "stock_demo_agua", nombre: "Agua mineral", precio: 1500, cantidad: 2 },
            { itemId: "stock_demo_pelotas", nombre: "Tubo de pelotas", precio: 5000, cantidad: 1 },
          ],
          notas: "Sin hielo, y traer el tubo abierto por favor", estado: "nuevo", origen: "celular", total: 8000,
          historial: [{ estado: "nuevo", fecha: new Date(Date.now() - 4 * 60000).toISOString() }],
        },
        {
          id: "ped_demo_2", creado: new Date(Date.now() - 26 * 60000).toISOString(), fecha: HOY,
          hora: new Date(Date.now() - 26 * 60000).toTimeString().slice(0, 5),
          cancha: "Cancha 1", cliente: "Gaby, Caro", telefono: "11 5555-0101",
          items: [{ itemId: "stock_demo_grip", nombre: "Grip (unidad)", precio: 2000, cantidad: 2 }],
          estado: "encamino", origen: "mostrador", total: 4000,
          historial: [{ estado: "nuevo", fecha: new Date(Date.now() - 26 * 60000).toISOString() }, { estado: "encamino", fecha: new Date(Date.now() - 20 * 60000).toISOString() }],
        },
        {
          id: "ped_demo_3", creado: new Date(Date.now() - 90 * 60000).toISOString(), fecha: HOY,
          hora: new Date(Date.now() - 90 * 60000).toTimeString().slice(0, 5),
          cancha: "Cancha 3", cliente: "Thiara, Eli",
          items: [
            { itemId: "stock_demo_agua", nombre: "Agua mineral", precio: 1500, cantidad: 3 },
            { itemId: "stock_demo_pala", nombre: "Alquiler de pala", precio: 3000, cantidad: 1 },
          ],
          estado: "entregado", origen: "mostrador", total: 7500, cobrado: true, metodo: "Efectivo",
          historial: [{ estado: "nuevo", fecha: new Date(Date.now() - 90 * 60000).toISOString() }, { estado: "entregado", fecha: new Date(Date.now() - 70 * 60000).toISOString() }],
        },
        {
          id: "ped_demo_4", codigo: "P-MOS1", creado: new Date(Date.now() - 9 * 60000).toISOString(), fecha: HOY,
          hora: new Date(Date.now() - 9 * 60000).toTimeString().slice(0, 5),
          cancha: "Mostrador", esCancha: false, cliente: "Juan (socio)",
          items: [{ itemId: "stock_demo_agua", nombre: "Agua mineral", precio: 1500, cantidad: 1 }],
          estado: "preparando", origen: "mostrador", total: 1500,
          historial: [{ estado: "nuevo", fecha: new Date(Date.now() - 9 * 60000).toISOString() }, { estado: "preparando", fecha: new Date(Date.now() - 7 * 60000).toISOString() }],
        },
      ];
      return { reservas, turnos_fijos, clases, profesores, clase_alumnos, clase_pagos, caja, cierres_caja, stock, stock_movimientos, cuotas, cuotas_config: { monto: 15000, diaVencimiento: 10 }, escalera, cierres_torneo, visor_config, pedidos, pedidos_config: { lugares: ["Mostrador", "Para llevar", "Cantina"], recordatorio: 0 } };
    })(),
    movimientos_grupos: [
      { id: "mov_picantes_1", grupoId: "grupo_picantes", jugadorId: "jug_11", fecha: "2026-11-29", concepto: "Grip (unidad)", productoId: "prod_grip", cantidad: 2, precioUnitario: 2000, total: 4000, estado: "pendiente", pagos: [] },
      { id: "mov_picantes_2", grupoId: "grupo_picantes", jugadorId: "jug_13", fecha: "2026-11-29", concepto: "Tubo de pelotas", productoId: "prod_pelotas", cantidad: 1, precioUnitario: 5000, total: 5000, estado: "pendiente", pagos: [] },
      { id: "mov_picantes_3", grupoId: "grupo_picantes", jugadorId: "jug_13", fecha: "2026-11-29", concepto: "Alquiler de pala", productoId: "prod_pala", cantidad: 1, precioUnitario: 3000, total: 3000, estado: "pendiente", pagos: [] },
    ],
  };
}
