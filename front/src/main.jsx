import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// a paleta vem antes pq o index.css usa as variaveis q ela cria
import './paleta.css'
import './index.css'
import App from './App.jsx'

// ponto de entrada do react, monta o App dentro da div#root do index.html
// o StrictMode roda os effects 2x em dev pra achar bug, em producao n faz isso
// o BrowserRouter é o q faz as rotas (/pix, /extrato...) funcionarem sem recarregar a pagina
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)