import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { idioma, t } from './idioma'

document.documentElement.lang = idioma
document.title = t(document.title, 'OT Web | Custom software, e-commerce and automation', 'OT Web | Software sob medida, e-commerce e automação')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
