import { useTranslation } from '../../components/AppearanceControls'
import type { Schemas } from '../../../shared/api/client'
import { SegmentLegend, StackedBar, levelSegments } from '../../components/charts'
import { Card, Empty, Notice } from '../../ui'

export function OverviewCompetenciesCard({ competencies }: { competencies: Schemas['OverviewCompetencies'] }) {
  const t = useTranslation()
  const { distribution, framework_version: version, has_data: hasData, suppressed } = competencies
  return (
    <Card title={t("Competencias", "Competencies")}>
      {suppressed || hasData === null ? (
        <Notice>{t("No se muestran cifras de competencias por el tamaño del grupo.", "Competency figures are hidden because the group is too small.")}</Notice>
      ) : version === null ? (
        <Empty>{t("Esta cohorte aún no tiene un árbol de competencias asignado.", "This cohort does not have a competency framework yet.")}</Empty>
      ) : !hasData || distribution.length === 0 ? (
        <Empty>{t(`No hay evaluaciones en la versión ${version} del árbol de competencias.`, `There are no assessments in framework version ${version}.`)}</Empty>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">{t(`Versión ${version} del árbol de competencias. ${competencies.rule}`, `Competency framework version ${version}. Counts use the most recent assessment in this framework.`)}</p>
          <ul className="grid gap-4 lg:grid-cols-2">
            {distribution.map(({ codigo, nombre, counts }) => (
              <li key={codigo} className="space-y-2 rounded-xl border border-line p-4">
                <h3 className="text-sm font-semibold">{codigo} · {nombre}</h3>
                {counts ? <CompetencyDistribution counts={counts} /> : <p className="text-sm text-muted">{t("Sin cifras disponibles", "No figures available")}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

function CompetencyDistribution({ counts }: { counts: Schemas['LevelCount'] }) {
  const t = useTranslation()
  const segments = levelSegments({
    n1: counts.level_1, n2: counts.level_2, n3: counts.level_3, none: counts.not_assessed,
  }).map((segment, index) => ({ ...segment, label: t(segment.label, index === 3 ? 'Not assessed' : `Level ${index + 1}`) }))
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  return (
    <>
      <StackedBar segments={segments} total={total} />
      <SegmentLegend segments={segments} total={total} />
    </>
  )
}
