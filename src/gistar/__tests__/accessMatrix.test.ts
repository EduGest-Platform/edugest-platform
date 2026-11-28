import { describe, expect, it } from "vitest"
import {
  MATRIX_ROLES,
  RESPONSIBILITIES,
  accessFor,
  buildAccessMatrix,
} from "../accessMatrix"
import { menuFor } from "../config"

describe("access matrix", () => {
  it("follows the real menu instead of a hand-copied list", () => {
    for (const apiMode of [false, true]) {
      for (const row of buildAccessMatrix(apiMode)) {
        for (const role of MATRIX_ROLES) {
          const inMenu = menuFor(role, apiMode).includes(row.view)
          expect(row.access[role] === "menu").toBe(inMenu)
        }
      }
    }
  })

  it("shows the audit log and this matrix to administration only", () => {
    for (const view of ["auditoria", "permisos"] as const) {
      for (const role of MATRIX_ROLES) {
        expect(accessFor(role, view, true)).toBe(
          role === "admin" ? "menu" : "none",
        )
      }
    }
  })

  it("never gives applicants or coders a staff screen", () => {
    for (const role of ["aspirante", "coder"] as const) {
      for (const view of [
        "candidaturas",
        "tablero",
        "auditoria",
        "permisos",
        "alertas",
      ] as const) {
        expect(accessFor(role, view, true)).toBe("none")
      }
    }
  })

  it("marks drill-down screens separately from menu entries", () => {
    expect(accessFor("docente", "ficha", false)).toBe("drilldown")
  })

  it("lists API-only screens only in API mode", () => {
    expect(accessFor("admin", "candidaturas", false)).toBe("none")
    expect(accessFor("admin", "candidaturas", true)).toBe("menu")
  })

  it("leaves out screens nobody can open", () => {
    for (const row of buildAccessMatrix(true)) {
      expect(MATRIX_ROLES.some((role) => row.access[role] !== "none")).toBe(
        true,
      )
    }
  })

  it("says that only administration assigns internal roles", () => {
    for (const role of [
      "admin",
      "coordinacion",
      "fundacion",
      "seleccion",
      "docente",
    ] as const) {
      expect(RESPONSIBILITIES[role].assignedBy).toBe("Administración")
    }
  })
})
