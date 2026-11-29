import Stage from './stage/Stage'
import Operator from './operator/Operator'
import Team from './team/Team'

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'

  if (path.startsWith('/operator')) return <Operator />
  if (path.startsWith('/team')) {
    const id = path.split('/')[2] || 't1'
    return <Team teamId={id} />
  }
  return <Stage />
}
