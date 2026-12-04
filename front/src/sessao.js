import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { auth } from './firebase'
import { chamar } from './api'

export function useSair() {
  const navegar = useNavigate()
  return useCallback(() => {
    localStorage.removeItem('token')
    signOut(auth)
    navegar('/login')
  }, [navegar])
}

export function useSessao() {
  const sair = useSair()
  const [usuario, setUsuario] = useState(null)
  const [conta, setConta] = useState(null)
  const [semConta, setSemConta] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let ativo = true
    async function carregar() {
      try {
        const [u, c] = await Promise.all([
          chamar('/auth/eu'),
          chamar('/contas/minha').catch((err) => {
            if (err.status === 404) return null
            throw err
          }),
        ])
        if (!ativo) return
        setUsuario(u)
        setConta(c)
        setSemConta(!c)
      } catch (err) {
        if (err.status === 401) sair()
        else if (ativo) setErro(err.message)
      } finally {
        if (ativo) setCarregando(false)
      }
    }
    carregar()
    return () => { ativo = false }
  }, [sair])

  const contaCriada = useCallback((c) => {
    setConta(c)
    setSemConta(false)
  }, [])

  return { usuario, conta, setConta, contaCriada, semConta, carregando, erro, sair }
}
