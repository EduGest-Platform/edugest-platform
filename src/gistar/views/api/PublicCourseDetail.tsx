import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import type { PublicCourse } from '../../../shared/api/publicCatalog'
import { Button, Card, Notice } from '../../ui'
import { courseDate, type PublicResource } from './PublicCourseList'

export function PublicCourseDetail({ state, onBack, onRetry, onApply }: {
  state: PublicResource<PublicCourse>
  onBack: () => void
  onRetry: () => void
  onApply: (course: PublicCourse) => void
}) {
  const language = useLanguage()
  const t = useTranslation()
  return <section lang={language} aria-labelledby="public-course-title" className="grid gap-4">
    <h1 id="public-course-title" tabIndex={-1} className="text-2xl font-bold text-heading">
      {state.status === 'ready' ? state.data.name : t('Ficha de formación', 'Course details')}
    </h1>
    <Button className="justify-self-start" variant="ghost" onClick={onBack}>{t('Volver al catálogo', 'Back to catalogue')}</Button>
    {state.status === 'loading' && <p role="status">{t('Cargando la ficha de formación…', 'Loading course details…')}</p>}
    {state.status === 'error' && <>
      <Notice tone="warning" live="assertive"><span lang="es">{state.message}</span></Notice>
      <Button onClick={onRetry}>{t('Volver a cargar la ficha', 'Reload course details')}</Button>
    </>}
    {state.status === 'ready' && <Card>
      <p className="mb-3 font-medium">{state.data.program_name}</p>
      <dl className="grid gap-2 text-sm">
        <div><dt className="font-semibold">{t('Apertura de solicitudes', 'Applications open')}</dt><dd><time dateTime={state.data.opens_on}>{courseDate(state.data.opens_on, language)}</time></dd></div>
        <div><dt className="font-semibold">{t('Cierre de solicitudes', 'Applications close')}</dt><dd><time dateTime={state.data.closes_on}>{courseDate(state.data.closes_on, language)}</time></dd></div>
        <div><dt className="font-semibold">{t('Plazas ofertadas', 'Places offered')}</dt><dd>{state.data.capacity}</dd></div>
      </dl>
      <p className="my-4 text-sm">{state.data.admission_state === 'abierta' ? t('Inscripción abierta. Enviar una solicitud no garantiza una plaza.', 'Applications are open. Applying does not guarantee a place.') : t('Inscripción cerrada. Puedes consultar otras formaciones en el catálogo.', 'Applications are closed. Browse the catalogue for other courses.')}</p>
      {state.data.admission_state === 'abierta' && <Button onClick={() => onApply(state.data)}>{t('Solicitar plaza', 'Apply for a place')}</Button>}
      <p className="mt-4 text-xs text-muted">{t('Datos sintéticos del servidor. Requisitos y contenidos adicionales pendientes de publicación; no se deducen de esta ficha.', 'Synthetic server data. Course requirements and additional content have yet to be published.')}</p>
    </Card>}
  </section>
}
