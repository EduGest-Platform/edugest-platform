// Access panel and training setup. The server enforces every rule; these helpers only explain what it returns.
import type { Schemas } from '../shared/api/client'
import type { WelcomeDraft } from './learnerAccount'

export type Person = Schemas['StaffMemberOut']
export type RoleName = Schemas['StaffRoleOut']['role']
export type CallSetup = Schemas['CallSetupOut']

export const ROLE_NAMES: Record<RoleName, string> = {
  admin: 'Administración',
  coordinacion: 'Coordinación',
  captacion: 'Captación',
  seleccion: 'Selección',
  docente: 'Docente',
}

/** What each role is for, in the words of the person who gives it. */
export const ROLE_HELP: Record<RoleName, string> = {
  admin: 'Todo, incluidas las cuentas nuevas.',
  coordinacion: 'Tablero, votación, accesos y convocatorias. No crea cuentas.',
  captacion: 'Fichas, contactos, requisitos y convocatoria a selección.',
  seleccion: 'Fichas, entrevistas, votación y alta de coders.',
  docente: 'Su cohorte. En el tablero, opina sobre las personas convocadas.',
}

export function filterPeople(people: readonly Person[], text: string, role: RoleName | ''): Person[] {
  const needle = text.trim().toLowerCase()
  return people.filter((person) =>
    (!needle || `${person.display_name} ${person.email}`.toLowerCase().includes(needle))
    && (!role || person.roles.some((assignment) => assignment.role === role)),
  )
}

/** What still stops a call from reaching enrollment, so nobody discovers it half way through (as happened with Data). */
export function callWarnings(call: CallSetup): string[] {
  const warnings: string[] = []
  if (!call.published) warnings.push('No está publicada: no admite inscripciones desde la web.')
  if (!call.cohorts.length) warnings.push('No tiene cohorte: no se podrá admitir a nadie.')
  if (call.selectors < call.quorum) {
    warnings.push(`Solo ${call.selectors} persona(s) pueden votar y hacen falta ${call.quorum}. Da el rol de Selección en «Personas y accesos».`)
  }
  if (!call.requirements) warnings.push('No tiene requisitos definidos.')
  for (const cohort of call.cohorts) {
    if (!cohort.teachers.length) warnings.push(`La cohorte ${cohort.id} no tiene docente.`)
  }
  return warnings
}

export function buildStaffInvitation(created: Schemas['PersonCreated'], webUrl: string): WelcomeDraft {
  const name = created.display_name.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim()
  return {
    to: created.email,
    subject: 'Invitación a EduGest',
    body: [
      `Hola, ${name}:`,
      '',
      'Te hemos creado una cuenta en EduGest.',
      '',
      `Dirección: ${webUrl}`,
      'En «Cuenta de demostración», elige «Otra cuenta sintética…».',
      `Usuario: ${created.email}`,
      `Contraseña provisional: ${created.provisional_password}`,
      '',
      'Es una contraseña provisional y tendrás que cambiarla. En esta demostración el cambio de contraseña todavía no está disponible.',
      '',
      'Mensaje de demostración con datos sintéticos.',
    ].join('\n'),
  }
}
