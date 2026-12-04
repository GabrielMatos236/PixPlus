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

function RotaPrivada({ children }) {
  return localStorage.getItem('token') ? children : <Navigate to="/login" replace />
}

export default function App() {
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
      <Route path="/confirmar-email" element={<ConfirmarEmail />} />
      <Route path="/" element={<RotaPrivada><Inicio /></RotaPrivada>} />
      <Route path="/pix" element={<RotaPrivada><EnviarPix /></RotaPrivada>} />
      <Route path="/extrato" element={<RotaPrivada><Extrato /></RotaPrivada>} />
      <Route path="/receber" element={<RotaPrivada><Receber /></RotaPrivada>} />
      <Route path="/avisos" element={<RotaPrivada><Notificacoes /></RotaPrivada>} />
      <Route path="/perfil" element={<RotaPrivada><Perfil /></RotaPrivada>} />
      <Route path="/chaves" element={<RotaPrivada><Chaves /></RotaPrivada>} />
      <Route path="/encerrar" element={<RotaPrivada><EncerrarConta /></RotaPrivada>} />
      <Route path="/conta" element={<Navigate to="/perfil" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}