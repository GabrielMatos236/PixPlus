import { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Splash from './paginas/Splash'
import Login from './paginas/Login'
import Cadastro from './paginas/Cadastro'
import ConfirmarEmail from './paginas/ConfirmarEmail'
import Inicio from './paginas/Inicio'
import EnviarPix from './paginas/EnviarPix'
import Receber from './paginas/Receber'
import Extrato from './paginas/Extrato'
import Notificacoes from './paginas/Notificacoes'
import Perfil from './paginas/Perfil'
import Chaves from './paginas/Chaves'
import EncerrarConta from './paginas/EncerrarConta'

// Só deixa entrar quem tem token guardado; senão manda pro login.
function RotaPrivada({ children }) {
  return localStorage.getItem('token') ? children : <Navigate to="/login" replace />
}

export default function App() {
  // Splash na abertura do site (1,5 s, ou até tocar). Depois, as rotas decidem:
  // com token guardado vai pro Início, sem token vai pro Login.
  const [abrindo, setAbrindo] = useState(true)
  useEffect(() => {
    const timer = setTimeout(() => setAbrindo(false), 1500)
    return () => clearTimeout(timer)
  }, [])
  if (abrindo) return <Splash aoTerminar={() => setAbrindo(false)} />

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/cadastro" element={<Cadastro />} />
      {/* sem RotaPrivada: aqui a pessoa ainda não tem o nosso token, só o login do Firebase */}
      <Route path="/confirmar-email" element={<ConfirmarEmail />} />
      <Route path="/" element={<RotaPrivada><Inicio /></RotaPrivada>} />
      <Route path="/pix" element={<RotaPrivada><EnviarPix /></RotaPrivada>} />
      <Route path="/extrato" element={<RotaPrivada><Extrato /></RotaPrivada>} />
      <Route path="/receber" element={<RotaPrivada><Receber /></RotaPrivada>} />
      {/* "/avisos", e não "/notificacoes": o proxy do Vite manda pro back tudo que começa
          com /notificacoes, então um F5 nessa tela mostraria o JSON da API no lugar do app */}
      <Route path="/avisos" element={<RotaPrivada><Notificacoes /></RotaPrivada>} />
      <Route path="/perfil" element={<RotaPrivada><Perfil /></RotaPrivada>} />
      <Route path="/chaves" element={<RotaPrivada><Chaves /></RotaPrivada>} />
      <Route path="/encerrar" element={<RotaPrivada><EncerrarConta /></RotaPrivada>} />
      {/* a antiga "Minha conta" virou Perfil + Minhas chaves + Encerrar conta */}
      <Route path="/conta" element={<Navigate to="/perfil" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}