import { createRoot } from 'react-dom/client'
import '@fontsource-variable/josefin-sans'
import '@fontsource-variable/figtree'
import 'katex/dist/katex.min.css'
import './style.css'
import { App } from './ui/App'
createRoot(document.getElementById('root')!).render(<App />)
