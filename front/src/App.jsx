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

// so deixa entrar quem tem token guardado, senao manda pro login
// obs isso é so pra navegação, quem protege os dados de vdd é o back conferindo o jwt
function RotaPrivada({ children }) {
  return localStorage.getItem('token') ? children : <Navigate to="/login" replace />
}

export default function App() {
  // splash qnd abre o site (1,5s ou ate a pessoa tocar). dps as rotas decidem
  // com token guardado vai pro inicio, sem token vai pro login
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
      {/* sem RotaPrivada pq aqui a pessoa ainda n tem o nosso token, so o login do firebase */}
      <Route path="/confirmar-email" element={<ConfirmarEmail />} />
      <Route path="/" element={<RotaPrivada><Inicio /></RotaPrivada>} />
      <Route path="/pix" element={<RotaPrivada><EnviarPix /></RotaPrivada>} />
      <Route path="/extrato" element={<RotaPrivada><Extrato /></RotaPrivada>} />
      <Route path="/receber" element={<RotaPrivada><Receber /></RotaPrivada>} />
      {/* é "/avisos" e n "/notificacoes" pq o proxy do vite manda pro back tudo q comeca
          com /notificacoes, ai um F5 nessa tela ia mostrar o json da api no lugar do app */}
      <Route path="/avisos" element={<RotaPrivada><Notificacoes /></RotaPrivada>} />
      <Route path="/perfil" element={<RotaPrivada><Perfil /></RotaPrivada>} />
      <Route path="/chaves" element={<RotaPrivada><Chaves /></RotaPrivada>} />
      <Route path="/encerrar" element={<RotaPrivada><EncerrarConta /></RotaPrivada>} />
      {/* a antiga "minha conta" virou perfil + minhas chaves + encerrar conta */}
      <Route path="/conta" element={<Navigate to="/perfil" replace />} />
      {/* qualquer rota q n existe cai no inicio */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}