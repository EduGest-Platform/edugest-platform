import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  IdCard,
  ClipboardCheck,
  FileStack,
  FileText,
  GraduationCap,
  Home,
  LayoutGrid,
  LifeBuoy,
  ListChecks,
  MessageSquareText,
  PenLine,
  ScrollText,
  TrendingUp,
  Users,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react'
import { dataSourceFor } from '../shared/api/config'
import type { Role, View } from './types'

export const ROLES: Record<Role, string> = {
  admin: 'Administración',
  docente: 'Docente',
  coder: 'Coder / alumnado',
  aspirante: 'Aspirante',
  fundacion: 'Personal fundación',
  seleccion: 'Selección',
  coordinacion: 'Coordinación',
}

export const MENUS: Record<Role, View[]> = {
  admin: ['dashboard', 'eventos', 'calendario', 'programas', 'competencias', 'rubricas', 'auditoria'],
  docente: ['dashboard', 'cohortes', 'analitica', 'eventos', 'calendario', 'alumnado', 'competencias', 'rubricas', 'entregas', 'asistencia', 'alertas', 'candidaturas', 'asistente'],
  coder: ['dashboard', 'eventos', 'calendario', 'progreso', 'entregas', 'asistente'],
  aspirante: ['dashboard', 'eventos', 'calendario', 'inscripcion', 'candidatura'],
  fundacion: ['dashboard', 'eventos', 'calendario', 'candidaturas', 'alertas'],
  seleccion: ['dashboard', 'eventos', 'calendario', 'candidaturas'],
  coordinacion: ['dashboard', 'eventos', 'calendario', 'cohortes'],
}

/** Views reachable by drill-down but not listed in the menu. */
export const EXTRA_VIEWS: Partial<Record<Role, View[]>> = { docente: ['ficha'] }
/** Views a role only has with the server, because they show real server data and the local demo has none for it. */
const API_ONLY_VIEWS: Partial<Record<Role, View[]>> = {
  // «Mi candidatura» is not offered to coders (team decision 03/12/2026): their panel is progress, submissions and the
  // assistant; the application belongs to the applicant view.
  // KAN-63 (T60): documents the assistant answers from. Teachers manage them; coordination only reads (Melissa Q16).
  docente: ['documentos'],
  // KAN-275 (PO 27/11/2026): administration registers applications from the screen too.
  admin: ['candidaturas', 'cohortes', 'tablero', 'accesos', 'documentos', 'asistencia'],
  fundacion: ['tablero'],
  seleccion: ['tablero'],
  // PO 30/11/2026: coordination follows the shared board of candidatures.
  coordinacion: ['candidaturas', 'accesos', 'programas', 'documentos'],
}

/**
 * Views without a server source that say so instead of showing local data, so they are safe to offer.
 * Empty since 02/12/2026: «Eventos» (KAN-278) only said «no disponible» in every menu, which looked broken in the demo.
 * It comes back to the server menu when the API lists events.
 */
export const HONEST_WITHOUT_SERVER: View[] = []

const safeWithServer = (view: View, role: Role) =>
  dataSourceFor(view, true, role) === 'api' || HONEST_WITHOUT_SERVER.includes(view)

/**
 * With the server, never a view with local demo data: its figures and names are not those of whoever signed in, and a
 * person must only see what is theirs (PO decision 30/11/2026).
 */
export const menuFor = (role: Role, apiMode: boolean): View[] =>
  apiMode
    ? [...MENUS[role], ...(API_ONLY_VIEWS[role] ?? [])].filter((view) => safeWithServer(view, role))
    : MENUS[role]

export const canOpen = (role: Role, v: View, apiMode = false) =>
  menuFor(role, apiMode).includes(v) || (!apiMode && !!EXTRA_VIEWS[role]?.includes(v))

export const VIEWS: Record<View, { label: string; icon: LucideIcon }> = {
  dashboard: { label: 'Inicio', icon: Home },
  analitica: { label: 'Analítica del grupo', icon: BarChart3 },
  calendario: { label: 'Calendario', icon: CalendarDays },
  eventos: { label: 'Eventos', icon: CalendarRange },
  rubricas: { label: 'Rúbricas', icon: ClipboardList },
  ficha: { label: 'Ficha del coder', icon: IdCard },
  programas: { label: 'Programas', icon: LayoutGrid },
  accesos: { label: 'Personas y accesos', icon: Users },
  competencias: { label: 'Competencias', icon: ListChecks },
  auditoria: { label: 'Auditoría', icon: ScrollText },
  alumnado: { label: 'Alumnado', icon: Users },
  asistencia: { label: 'Asistencia', icon: ClipboardCheck },
  entregas: { label: 'Entregas', icon: FileStack },
  alertas: { label: 'Tutoría y alertas', icon: LifeBuoy },
  asistente: { label: 'Asistente EduGest', icon: MessageSquareText },
  progreso: { label: 'Mi progreso', icon: TrendingUp },
  inscripcion: { label: 'Inscripción', icon: PenLine },
  candidatura: { label: 'Mi candidatura', icon: UserRoundCheck },
  candidaturas: { label: 'Candidaturas', icon: GraduationCap },
  tablero: { label: 'Tablero de programas', icon: ClipboardList },
  cohortes: { label: 'Cohortes', icon: BookOpen },
  documentos: { label: 'Documentos del asistente', icon: FileText },
}

export const APP_STATES = [
  'borrador',
  'enviada',
  'requisitos_en_revision',
  'convocada',
  'evaluacion_en_curso',
  'pendiente_decision_humana',
] as const

export const FINAL_STATES = ['admitida', 'lista_espera', 'no_admitida'] as const

export { ASPIRANT_ID, CODER_ID } from './domain'

export const humanize = (s: string | null | undefined) => (s || 'pendiente').replace(/_/g, ' ')
