import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// a paleta vem antes pq o index.css usa as variaveis dela
import './paleta.css'
import './index.css'
import App from './App.jsx'

// entrada do react, monta o App na div#root do index.html
// o StrictMode roda os effects 2x so em dev pra achar bug
// o BrowserRouter faz as rotas funcionarem sem recarregar a pagina
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)