import { API_MODE } from "../../shared/api/config"
import {
  MATRIX_ROLES,
  RESPONSIBILITIES,
  buildAccessMatrix,
  type Access,
} from "../accessMatrix"
import { ROLES } from "../config"
import { Card, Notice, PageTitle } from "../ui"

const ACCESS_TEXT: Record<Access, string> = {
  menu: "En su menú",
  drilldown: "Desde otra pantalla",
  none: "Sin acceso",
}

/** Text is always present, so the cell never depends on colour alone. */
function AccessCell({ access }: { access: Access }) {
  if (access === "none") {
    return (
      <span className="text-muted">
        <span aria-hidden>—</span>
        <span className="sr-only">{ACCESS_TEXT.none}</span>
      </span>
    )
  }
  const tone =
    access === "menu"
      ? "bg-teal-50 text-teal-900 ring-teal-200"
      : "bg-mist text-navy ring-navy/15"
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tone}`}
    >
      {ACCESS_TEXT[access]}
    </span>
  )
}

function ResponsibilityList() {
  return (
    <dl className="grid gap-4 md:grid-cols-2">
      {MATRIX_ROLES.map((role) => {
        const r = RESPONSIBILITIES[role]
        return (
          <div key={role} className="rounded-xl border border-line p-4">
            <dt className="font-semibold text-ink">{ROLES[role]}</dt>
            <dd className="mt-1 text-sm text-ink">{r.duty}</dd>
            <dd className="mt-2 text-xs text-muted">
              Alcance: {r.scope} · Lo asigna: {r.assignedBy}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

function MatrixTable() {
  const rows = buildAccessMatrix(API_MODE)
  return (
    <div className="-mx-6 overflow-x-auto px-6">
      <table className="w-full min-w-[860px] border-collapse text-sm">
        <caption className="sr-only">
          Pantallas que puede abrir cada perfil en la aplicación web
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="border-b border-line pb-2.5 pr-3 text-left text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Pantalla
            </th>
            {MATRIX_ROLES.map((role) => (
              <th
                key={role}
                scope="col"
                className="border-b border-line pb-2.5 pr-3 text-left text-xs font-semibold uppercase tracking-wide text-muted"
              >
                {ROLES[role]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.view}>
              <th
                scope="row"
                className="border-b border-line py-3 pr-3 text-left font-semibold text-ink"
              >
                {row.label}
              </th>
              {MATRIX_ROLES.map((role) => (
                <td
                  key={role}
                  className="border-b border-line py-3 pr-3 align-middle"
                >
                  <AccessCell access={row.access[role]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function AccessMatrix() {
  return (
    <>
      <PageTitle
        eyebrow="Administración"
        title="Permisos por vista"
        sub="Qué hace cada perfil y qué pantallas puede abrir. Los roles internos solo los asigna administración: nadie los elige al registrarse."
      />
      <Notice>
        Esta tabla muestra el menú de la aplicación
        {API_MODE ? " con el servidor" : " en modo demo local"}. Ocultar una
        pantalla no protege los datos: la API comprueba el rol y su ámbito
        (programa, convocatoria o cohorte) en cada petición, y responde «sin
        permiso» si no corresponde.
      </Notice>
      <Card title="Responsabilidades">
        <ResponsibilityList />
      </Card>
      <Card title="Acceso a cada pantalla" className="mt-6">
        <MatrixTable />
      </Card>
    </>
  )
}
