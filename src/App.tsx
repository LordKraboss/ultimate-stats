import { useRoute } from './router'
import Home from './screens/Home'
import Players from './screens/Players'
import TournamentForm from './screens/TournamentForm'
import TournamentPage from './screens/TournamentPage'
import LiveMatch from './screens/LiveMatch'
import Stats from './screens/Stats'

export default function App() {
  const { path, query } = useRoute()
  const [a, b, c] = path
  if (a === 'players') return <Players />
  if (a === 't' && b === 'new') return <TournamentForm />
  if (a === 't' && b && c === 'edit') return <TournamentForm id={b} />
  if (a === 't' && b) return <TournamentPage id={b} />
  if (a === 'm' && b) return <LiveMatch id={b} />
  if (a === 'stats') return <Stats query={query} />
  return <Home />
}
