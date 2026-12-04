import type { Role, View } from './types'

export const EN_MENU = {
  dashboard: 'Home',
  analitica: 'Analytics',
  calendario: 'Calendar',
  rubricas: 'Rubrics',
  ficha: 'Student profile',
  programas: 'Programs',
  accesos: 'People and access',
  competencias: 'Competencies',
  auditoria: 'Audit',
  alumnado: 'Students',
  asistencia: 'Attendance',
  entregas: 'Submissions',
  alertas: 'Alerts',
  asistente: 'Assistant',
  progreso: 'My progress',
  inscripcion: 'Registration',
  candidatura: 'My application',
  candidaturas: 'Applications',
  cohortes: 'Cohorts',
  tablero: 'Program board',
  eventos: 'Events',
  documentos: 'Assistant documents',
} satisfies Record<View | 'eventos', string>

export const EN_ROLES = {
  admin: 'Administration',
  docente: 'Teacher',
  coder: 'Learner',
  aspirante: 'Applicant',
  fundacion: 'Foundation staff',
  seleccion: 'Selection',
  coordinacion: 'Coordination',
} satisfies Record<Role, string>
