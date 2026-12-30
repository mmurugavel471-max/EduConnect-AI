import { useCallback, useEffect, useMemo, useState } from 'react'
import AuthContext from './authContextValue.js'
import * as authService from '../services/authService.js'

function getApiMessage(error, fallback) {
  return error.response?.data?.message || fallback
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true

    authService.getCurrentUser()
      .then((result) => {
        if (active) setUser(result.user)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [])

  const login = useCallback(async (credentials) => {
    setError(null)
    try {
      const result = await authService.login(credentials)
      setUser(result.user)
      return result.user
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Unable to sign in right now.'))
      throw requestError
    }
  }, [])

  const logout = useCallback(async () => {
    setError(null)
    try {
      return await authService.logout()
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Unable to sign out right now.'))
      throw requestError
    } finally {
      setUser(null)
    }
  }, [])

  const signup = useCallback(async (details) => {
    setError(null)
    try {
      return await authService.register(details)
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Unable to create the account right now.'))
      throw requestError
    }
  }, [])

  const value = useMemo(() => ({ user, loading, error, login, logout, signup }), [user, loading, error, login, logout, signup])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

