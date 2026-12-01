/** Local browser integration fixture. No production entry point or backend operations. */
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ApiSessionProvider } from '../../src/shared/api/session'
import { ServerSelection } from '../../src/gistar/views/api/ServerSelection'
import { ServerWithdrawal } from '../../src/gistar/views/api/ServerWithdrawal'

const unchanged = () => {}
function Fixture() {
  const [revision, setRevision] = useState(0)
  return <main>
    <h1>Integración sintética de salida y plazas</h1>
    <ServerSelection applicationId="synthetic-app" callId="SYNTH-CALL" refreshVersion={revision}
      onDirty={unchanged} onChanged={unchanged} />
    <ServerWithdrawal applicationId="synthetic-app" stage="admitida" onDirty={unchanged}
      onRecorded={() => setRevision(value => value + 1)} />
  </main>
}
createRoot(document.getElementById('root')!).render(<ApiSessionProvider><Fixture /></ApiSessionProvider>)
