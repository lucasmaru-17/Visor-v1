import { createContext, useContext } from "react";
import type { AppData } from "./logic";

/** Datos del club disponibles en cualquier componente (lo usan las validaciones de cancha ocupada). */
export const DatosContext = createContext<AppData | null>(null);
export const useDatosClub = () => useContext(DatosContext);
