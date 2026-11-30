import { useLanguage, useTranslation } from '../../components/AppearanceControls'
import type { PublicCourse, PublicCoursePage } from '../../../shared/api/publicCatalog'
import { Button, Card, Field, Notice, inputCls } from '../../ui'

export type CatalogAdmissionFilter = '' | 'abierta' | 'cerrada'
export type PublicResource<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: T }
export const COURSE_PAGE_SIZE = 20

/** Calendar dates have no time zone; never shift an application deadline to the previous day. */
export function courseDate(value: string, language: 'es' | 'en' = 'es') {
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'es-ES', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`))
}

export function PublicCourseList({ state, admission, offset, onFilter, onPage, onOpen, onRetry }: {
  state: PublicResource<PublicCoursePage>
  admission: CatalogAdmissionFilter
  offset: number
  onFilter: (filter: CatalogAdmissionFilter) => void
  onPage: (offset: number) => void
  onOpen: (course: PublicCourse) => void
  onRetry: () => void
}) {
  const language = useLanguage()
  const t = useTranslation()
  return <section lang={language} aria-labelledby="public-catalog-title" className="grid gap-4">
    <header>
      <h1 id="public-catalog-title" tabIndex={-1} className="text-2xl font-bold text-heading">{t('Formaciones disponibles', 'Available courses')}</h1>
      <p className="text-sm text-muted">{t('Ofertas publicadas del servidor · Demostración con datos sintéticos.', 'Published courses from the server · Synthetic demo data.')}</p>
    </header>
    <Field label={t('Estado de convocatoria', 'Intake status')} htmlFor="public-admission-filter">
      <select id="public-admission-filter" className={inputCls} value={admission}
        onChange={(event) => onFilter(event.target.value as CatalogAdmissionFilter)}>
        <option value="">{t('Todas las publicadas', 'All published courses')}</option>
        <option value="abierta">{t('Inscripción abierta', 'Applications open')}</option>
        <option value="cerrada">{t('Inscripción cerrada', 'Applications closed')}</option>
      </select>
    </Field>
    {state.status === 'loading' && <p role="status">{t('Cargando formaciones…', 'Loading courses…')}</p>}
    {state.status === 'error' && <div className="grid justify-items-start gap-3">
      <Notice tone="warning" live="assertive"><span lang="es">{state.message}</span></Notice>
      <Button onClick={onRetry}>{t('Volver a cargar formaciones', 'Reload courses')}</Button>
    </div>}
    {state.status === 'ready' && <>
      <p role="status" className="text-sm text-muted">{t(`${state.data.total} ofertas publicadas con este filtro.`, `Published courses with this filter: ${state.data.total}`)}</p>
      {!state.data.items.length && <Notice live="polite">{t('No hay formaciones en esta página con el filtro elegido. Prueba otro filtro o vuelve a la página anterior.', 'There are no courses on this page for the selected filter. Try another filter or go back one page.')}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        {state.data.items.map((course) => <Card key={course.id}>
          <h2 className="text-lg font-bold text-heading">{course.name}</h2>
          <p className="text-sm text-muted">{course.program_name}</p>
          <p className="my-2 text-sm">{t('Solicitud', 'Applications')}: <time dateTime={course.opens_on}>{courseDate(course.opens_on, language)}</time> – <time dateTime={course.closes_on}>{courseDate(course.closes_on, language)}</time></p>
          <p className="mb-3 text-sm">{course.admission_state === 'abierta' ? t('Inscripción abierta', 'Applications open') : t('Inscripción cerrada', 'Applications closed')}</p>
          <Button variant="ghost" aria-label={t(`Ver formación: ${course.name}`, `View course: ${course.name}`)} onClick={() => onOpen(course)}>{t('Ver formación', 'View course')}</Button>
        </Card>)}
      </div>
      <nav aria-label={t('Páginas del catálogo', 'Catalogue pages')} className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" disabled={offset === 0} onClick={() => onPage(Math.max(0, offset - COURSE_PAGE_SIZE))}>{t('Página anterior', 'Previous page')}</Button>
        <span className="text-sm">{t('Página', 'Page')} {Math.floor(offset / COURSE_PAGE_SIZE) + 1}</span>
        <Button variant="ghost" disabled={offset + COURSE_PAGE_SIZE >= state.data.total} onClick={() => onPage(offset + COURSE_PAGE_SIZE)}>{t('Página siguiente', 'Next page')}</Button>
      </nav>
    </>}
  </section>
}
