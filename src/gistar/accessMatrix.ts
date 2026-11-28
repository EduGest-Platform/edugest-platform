import { EXTRA_VIEWS, VIEWS, menuFor } from "./config"
import type { Role, View } from "./types"

/**
 * How a role reaches a screen in the web app:
 * - 'menu': it is in the role's side menu.
 * - 'drilldown': not in the menu, but reachable from another screen (for example a coder's profile).
 * - 'none': the role cannot open it.
 * The API still checks role and scope on every request; this only describes the web app.
 */
export type Access = "menu" | "drilldown" | "none"

export interface Responsibility {
  /** What the role is for, in plain Spanish. */
  duty: string
  /** How far its data reaches (matches the server scope types: global, program, call, cohort). */
  scope: string
  /** Who gives the role. Internal roles are never self-registered. */
  assignedBy: string
}

/** Column order: internal roles from widest to narrowest scope, then the two person states. */
export const MATRIX_ROLES: Role[] = [
  "admin",
  "coordinacion",
  "fundacion",
  "seleccion",
  "docente",
  "coder",
  "aspirante",
]

export const RESPONSIBILITIES: Record<Role, Responsibility> = {
  admin: {
    duty: "Configura programas, convocatorias, competencias y rúbricas. Invita al personal, aprueba sus accesos y consulta la auditoría.",
    scope: "Global",
    assignedBy: "Administración",
  },
  coordinacion: {
    duty: "Sigue cohortes y convocatorias con cifras agregadas. No decide admisiones.",
    scope: "Global, solo cifras agregadas",
    assignedBy: "Administración",
  },
  fundacion: {
    duty: "Captación: registra contactos y candidaturas, revisa requisitos y acompaña a las personas.",
    scope: "Su programa",
    assignedBy: "Administración",
  },
  seleccion: {
    duty: "Revisa requisitos, organiza jornadas y entrevistas, vota en la deliberación y publica respuestas revisadas.",
    scope: "Su convocatoria",
    assignedBy: "Administración",
  },
  docente: {
    duty: "Lleva su cohorte: asistencia, competencias, rúbricas, entregas, feedback y alertas de apoyo.",
    scope: "Su cohorte",
    assignedBy: "Administración",
  },
  coder: {
    duty: "Consulta su propio progreso, sus entregas y su calendario.",
    scope: "Solo sus datos",
    assignedBy: "Se activa al matricularse; no es un rol interno",
  },
  aspirante: {
    duty: "Envía su solicitud y consulta su propio estado.",
    scope: "Solo sus datos",
    assignedBy: "Inscripción pública; no es un rol interno",
  },
}

export function accessFor(role: Role, view: View, apiMode: boolean): Access {
  if (menuFor(role, apiMode).includes(view)) return "menu"
  if (EXTRA_VIEWS[role]?.includes(view)) return "drilldown"
  return "none"
}

export interface MatrixRow {
  view: View
  label: string
  access: Record<Role, Access>
}

/** One row per screen that at least one role can open, in the menu's own order. */
export function buildAccessMatrix(apiMode: boolean): MatrixRow[] {
  const views = Object.keys(VIEWS) as View[]
  return views
    .map((view) => ({
      view,
      label: VIEWS[view].label,
      access: Object.fromEntries(
        MATRIX_ROLES.map((role) => [role, accessFor(role, view, apiMode)]),
      ) as Record<Role, Access>,
    }))
    .filter((row) => MATRIX_ROLES.some((role) => row.access[role] !== "none"))
}
