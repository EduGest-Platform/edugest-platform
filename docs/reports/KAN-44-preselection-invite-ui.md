# KAN-44 — Convocar a selección desde la ficha / Invite to selection from the dossier

## ES

**Por qué.** En la auditoría de staging del 28/11/2026 una candidatura no pudo salir de «Enviada» y la demo se cortó ahí. La API ya permitía convocar (KAN-153), pero esa tarea se cerró sin interfaz y la web nunca llamaba a ese endpoint.

**Qué hace.** En la ficha, mientras la preselección está abierta, administración, captación y selección pueden convocar con motivo obligatorio y confirmación. Después, citaciones y deliberación vuelven a leer el servidor. El ámbito de cada convocatoria lo sigue comprobando la API.

**Errores.** Ante un rechazo se muestra el mensaje y se conserva el motivo; ante un conflicto, además, se vuelve a leer la ficha (si la etapa cambió, el formulario desaparece). Sin respuesta fiable (incluido 408), se bloquea el reenvío hasta que la ficha se vuelve a leer bien. No se puede convocar mientras «Deliberación humana» tiene texto sin guardar, porque la actualización lo descartaría.

**Pendiente.** Al desaparecer el panel tras convocar, el foco del teclado puede salir del diálogo (señalado en la revisión; sin comprobar).

**Límites.** Solo «convocar»: retirada expresa y silencio siguen sin interfaz. No envía avisos. Sin cambios de API, contrato ni migraciones. La denegación fuera de ámbito ya está cubierta en `api/tests/test_preselection_closure.py`.

## EN

**Why.** In the 2026-11-28 staging audit an application could not leave "Enviada", so the demo stopped there. The API could already invite (KAN-153), but that task closed without UI and the web never called the endpoint.

**What it does.** While pre-selection is open, admin, recruitment and selection staff can invite from the dossier with a required reason and an explicit confirmation. Appointment and deliberation panels then read the server again. The API still enforces the call scope.

**Errors.** A refusal shows the message and keeps the reason; a conflict also re-reads the dossier (if the stage moved on, the form goes away). With no trustworthy answer (408 included), resending stays blocked until the dossier is actually read again. Inviting is disabled while the deliberation panel holds unsaved text, because the refresh would discard it.

**Open.** After inviting, the panel disappears and keyboard focus may leave the dialog (raised in review; not verified).

**Limits.** Invitation only: express withdrawal and silence still have no UI. No notice is sent. No API, contract or migration change. Out-of-scope denial is already covered by `api/tests/test_preselection_closure.py`.
