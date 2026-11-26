import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getAuthStatus, login as loginRequest, logout as logoutRequest } from '../lib/db'
interface AuthValue { loading: boolean; authenticated: boolean; username?: string; login: (username: string, password: string, remember: boolean) => Promise<void>; logout: () => Promise<void> }
const AuthContext = createContext<AuthValue | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true), [authenticated, setAuthenticated] = useState(false), [username, setUsername] = useState<string>()
  useEffect(() => { void getAuthStatus().then(s => { setAuthenticated(s.authenticated); setUsername(s.username) }).finally(() => setLoading(false)) }, [])
  const value = useMemo<AuthValue>(() => ({ loading, authenticated, username, login: async (user, pass, remember) => { const result = await loginRequest(user, pass, remember); setAuthenticated(true); setUsername(result.username) }, logout: async () => { await logoutRequest(); setAuthenticated(false); setUsername(undefined) } }), [loading, authenticated, username])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('Thiếu AuthProvider'); return value }
