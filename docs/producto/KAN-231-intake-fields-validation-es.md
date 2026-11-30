# KAN-231 · Validación de los campos pendientes de la inscripción

Contrastado con `dev@8e20699` el 30/11/2026. Responsable: David. Revisión: Yohanna. Versión en inglés: [KAN-231-intake-fields-validation-en.md](KAN-231-intake-fields-validation-en.md).

## 1. Propósito y alcance

El [contrato vigente de inscripción (KAN-111)](kan-111-public-intake-contract.md) deja ocho campos del formulario real de Somos F5 fuera de la captura actual y pide validar, para cada uno, opciones, obligatoriedad, acceso, retención y minimización antes de incorporarlos. Este documento hace esa validación a partir de las decisiones ya tomadas por la Product Owner y del gobierno de datos de KAN-107. No las sustituye ni las repite: las consolida y señala lo que sigue abierto.

No cambia código, modelos ni contrato. Añadir estos campos a la inscripción es funcionalidad nueva: por la norma 7 del equipo queda como trabajo futuro (KAN-42).

## 2. Principios comunes

- **Solo datos sintéticos.** Teléfonos y correos ficticios en todos los entornos del proyecto.
- **Ninguna exclusión automática.** Edad, residencia, acceso a ordenador y situación personal se revisan siempre por una persona.
- **Sin puntuaciones ni cuotas.** Nacionalidad, género y situación personal no intervienen en ningún cálculo de preselección.
- **Fuera de listados y registros.** Los grupos protegidos (G3 y G6) solo se muestran en el detalle de la candidatura, nunca en listados, logs ni exportaciones.
- **Configuración por convocatoria.** Opciones y obligatoriedad dependen de cada formulario (bootcamp, curso de 15 h…), no de una regla global.

## 3. Validación por campo

| Campo | Opciones y formato | Obligatoriedad | Acceso (grupo KAN-107) | Minimización |
| --- | --- | --- | --- | --- |
| Teléfono | Formato internacional E.164, solo números ficticios | Sí | G1: captación, selección y administración dentro de su ámbito | Solo para contacto y recordatorios |
| Año de nacimiento | Lista de años; nunca la fecha completa | Sí | G2: igual que G1 | Requisito de edad por convocatoria (bootcamp: mayoría de edad; curso de 15 h: 16 o más), comprobado al inicio del curso. Con solo el año, los casos dudosos van a revisión humana |
| Provincia o localidad | Lista según lo publicado en cada convocatoria | Sí, cuando la convocatoria tiene requisito territorial | G4: igual que G1 | Sin requisito territorial ni finalidad documentada, no se pide |
| Nacionalidad y país de nacimiento | Países según ISO 3166-1 | Sí (decisión PO del 17/11) | G3 protegido: administración y selección por defecto; otros perfiles solo con concesión auditada | Solo en el detalle; nunca para valorar ni excluir |
| Género | Por versión de formulario. Referencia: Mujer · Hombre · Otro (no binario) · Prefiero no identificarme | Sí, con la opción «Prefiero no identificarme» | G3 protegido | Solo estadística agregada de sesgo |
| Experiencia en programación | Texto de 1 a 1.500 caracteres, con aviso de no incluir datos sensibles | Según convocatoria (sí en el bootcamp; no existe en el curso de 15 h) | G5: igual que G1 | Apoya la valoración humana; no se exige experiencia profesional |
| Acceso a ordenador o internet | Ordenador propio · Ordenador prestado · Ninguno | Según convocatoria | G5 | Para apoyo y logística; nunca excluye |
| Situación actual | Varias opciones con ID estable, configurables por convocatoria; «Ninguna de las anteriores» es excluyente | Sí, al menos una | G6 protegido como grupo completo, porque incluye discapacidad (categoría especial, art. 9 RGPD) | Justificar cada opción; revisión humana, sin ranking |

**Retención (los ocho campos).** Plazos pendientes de la Fundación, coordinados con [KAN-209](../reports/KAN-209-logs-export-retention.md). No se fija ningún plazo en este documento.

## 4. Puntos abiertos

| Punto | Quién decide | Efecto |
| --- | --- | --- |
| Finalidad del financiador para nacionalidad, país de nacimiento y género | Fundación (Melissa) | Sin ella, su necesidad con datos reales no está justificada |
| Plazos de conservación y procedimiento de supresión | Fundación / DPO | Necesarios antes de usar datos reales |
| Base jurídica para datos reales | Fundación / DPO | Fuera del alcance del proyecto (solo datos sintéticos) |
| Conjunto mínimo común entre formularios | Product Owner (KAN-42) | Define qué campos son comunes y cuáles dependen de la convocatoria |

## 5. Conclusión

Los ocho campos quedan validados para el diseño sintético: sus opciones, obligatoriedad, acceso y minimización están decididos y son coherentes con KAN-107. Su incorporación a la inscripción queda como trabajo futuro (KAN-42), sujeta a los puntos abiertos de la sección 4.

## Referencias

- [Contrato vigente de inscripción (KAN-111)](kan-111-public-intake-contract.md)
- [Inventario de campos de candidatura (KAN-92/93)](diccionario-campos-candidatura.md)
- [Diccionario de datos consolidado (KAN-107)](kan-107-1-diccionario-datos-consolidado.md)
- [Evaluación de privacidad (KAN-107)](kan-107-3-evaluacion-privacidad.md)
