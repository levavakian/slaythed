import { createRoot } from 'react-dom/client'
import { App, resume } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(<App initial={resume()} />)
