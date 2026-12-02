import type { ReactElement } from 'react'
import type { View } from './types'
import { ApiRiskAlerts } from './views/api/ApiRiskAlerts'
import { ApiHome } from './views/api/ApiHome'
import { ApiProgramDiscussionBoard } from './views/api/ServerDiscussions'
import { ApiCompetencies, ApiRubrics } from './views/api/ApiCompetencies'
import { ApiCohorts } from './views/api/ApiCohorts'
import { ApiCohortOverview } from './views/api/ApiCohortOverview'
import { ApiAttendance } from './views/api/ApiAttendance'
import { ApiCalendar } from './views/api/ApiCalendar'
import { ApiAssistant } from './views/api/ApiAssistant'
import { ApiAssistantDocuments } from './views/api/ApiAssistantDocuments'
import { ApiAccess } from './views/api/ApiAccess'
import { ApiSetup } from './views/api/ApiSetup'
import { ApiLearnerProgress } from './views/api/ApiLearnerProgress'
import { ApiFeedbackDeliveries } from './views/api/ApiFeedbackDeliveries'
import { ApiApplications, ApiAudit, ApiInscription, ApiMyApplications } from './views/api/ApiAdmissions'

/**
 * Screens that read/write the FastAPI backend in API mode.
 * Must list exactly the views in API_VIEWS (src/shared/api/config.ts); a test keeps both in sync.
 */
export const API_SCREENS: Partial<Record<View, () => ReactElement>> = {
  dashboard: ApiHome,
  cohortes: ApiCohorts,
  competencias: ApiCompetencies,
  rubricas: ApiRubrics,
  analitica: ApiCohortOverview,
  asistencia: ApiAttendance,
  calendario: ApiCalendar,
  alertas: ApiRiskAlerts,
  asistente: ApiAssistant,
  progreso: ApiLearnerProgress,
  entregas: ApiFeedbackDeliveries,
  inscripcion: ApiInscription,
  candidatura: ApiMyApplications,
  candidaturas: ApiApplications,
  tablero: ApiProgramDiscussionBoard,
  auditoria: ApiAudit,
  programas: ApiSetup,
  accesos: ApiAccess,
  documentos: ApiAssistantDocuments,
}
