import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { auth } from './firebase'
import { chamar } from './api'

// hook de sair do app. apaga o nosso token, desloga do firebase e volta pro login
export function useSair() {
  const navegar = useNavigate()
  // useCallback pra funcao ser sempre a msm, senao os useEffect q dependem dela rodavam em loop
  return useCallback(() => {
    localStorage.removeItem('token')
    signOut(auth)
    navegar('/login')
  }, [navegar])
}

// hook q pega o usuario (do auth) e a conta ativa (do contas), q quase toda tela usa
// semConta = a pessoa ainda n criou a chave pix ou encerrou a conta
// 401 em qualquer chamada = token venceu, entao sai
export function useSessao() {
  const sair = useSair()
  const [usuario, setUsuario] = useState(null)
  const [conta, setConta] = useState(null)
  const [semConta, setSemConta] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  useEffect(() => {
    // "ativo" evita mexer no state depois q a tela ja foi desmontada (a pessoa saiu antes de carregar)
    let ativo = true
    async function carregar() {
      try {
        // busca usuario e conta juntos. 404 na conta n é erro, so quer dizer q ainda n tem conta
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
    return () => { ativo = false } // cleanup do effect, roda qnd a tela desmonta
  }, [sair])

  // chamada qnd a pessoa cria a chave pix na tela inicial, ai ja atualiza sem recarregar tudo
  const contaCriada = useCallback((c) => {
    setConta(c)
    setSemConta(false)
  }, [])

  return { usuario, conta, setConta, contaCriada, semConta, carregando, erro, sair }
}
