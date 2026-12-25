import { useEffect, useState } from 'react'
import { session } from './api'
import { go, useRoute } from './router'
import { Library } from './screens/Library'
import { Review } from './screens/Review'
import { Welcome } from './screens/Welcome'

export default function App() {
  const [screen, id] = useRoute()
  const [ended, setEnded] = useState(false)

  useEffect(() => {
    const onEnd = () => {
      setEnded(true)
      go('/')
    }
    window.addEventListener('session-ended', onEnd)
    return () => window.removeEventListener('session-ended', onEnd)
  }, [])

  if (!session.get() || (screen !== 'library' && screen !== 'book')) {
    return <Welcome ended={ended} onStarted={() => setEnded(false)} />
  }
  return screen === 'book' && id ? <Review key={id} bookId={id} /> : <Library />
}
