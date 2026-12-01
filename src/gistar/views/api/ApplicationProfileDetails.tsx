import type { Schemas } from '../../../shared/api/client'
import { COMPUTER_OPTIONS, GENDER_OPTIONS, LEVEL_TEXT, SITUATION_OPTIONS } from '../../applicationForm'

type Detail = Schemas['ApplicationDetail']

const label = <T extends string>(options: { id: T; label: string }[], id: T | null | undefined) =>
  options.find((o) => o.id === id)?.label ?? 'No consta'

function countryName(code: string | null | undefined) {
  if (!code) return 'No consta'
  return new Intl.DisplayNames(['es'], { type: 'region' }).of(code) ?? code
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-2">
      <dt className="text-muted">{term}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/**
 * KAN-42 data of an application, for staff. The server leaves the protected groups (G3/G6) empty for profiles that may
 * not read them; this view says so instead of showing «No consta», so nobody thinks the person left them blank.
 */
export function ApplicationProfileDetails({ detail }: { detail: Detail }) {
  const p = detail.perfil
  const test = detail.prueba_nivel
  return (
    <div className="grid gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Prueba de nivel</p>
        {test ? (
          <p className="mt-1">
            Nivel orientativo <b>{LEVEL_TEXT[test.level].es.toLowerCase()}</b> ({test.correct} de {test.total}). Es un apoyo para la valoración del equipo; no decide ni descarta.
          </p>
        ) : (
          <p className="mt-1 text-muted">Sin prueba de nivel: la solicitud es anterior a la prueba o su formación no tiene una.</p>
        )}
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Datos de la solicitud</p>
        {p ? (
          <dl className="mt-1 grid gap-1.5">
            <Row term="Teléfono">{p.telefono}</Row>
            <Row term="Año de nacimiento">{p.anio_nacimiento}</Row>
            <Row term="Provincia">{p.provincia}</Row>
            <Row term="Horas por semana">{p.horas_semanales}</Row>
            <Row term="Acceso a ordenador">{label(COMPUTER_OPTIONS, p.acceso_ordenador)}</Row>
            <Row term="Experiencia">{p.experiencia_programacion ?? 'No consta'}</Row>
            {p.protegidos_visibles ? (
              <>
                <Row term="Nacionalidad">{countryName(p.nacionalidad)}</Row>
                <Row term="País de nacimiento">{countryName(p.pais_nacimiento)}</Row>
                <Row term="Género">{label(GENDER_OPTIONS, p.genero)}</Row>
                <Row term="Situación">{p.situacion?.map((s) => label(SITUATION_OPTIONS, s)).join(', ') || 'No consta'}</Row>
              </>
            ) : (
              <p className="text-xs text-muted">Nacionalidad, género y situación son datos protegidos: solo los ven selección y administración.</p>
            )}
          </dl>
        ) : (
          <p className="mt-1 text-muted">Solicitud anterior al formulario ampliado: no tiene estos datos.</p>
        )}
      </div>
    </div>
  )
}
