import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AdminRoute, PrivateRoute, PublicOnlyRoute } from '@/components/auth/RouteGuards'
import { AppShell } from '@/components/layout/AppShell'
import { AuthProvider } from '@/contexts/AuthContext'
import { PrivacyProvider } from '@/contexts/PrivacyContext'
import { AdminPage } from '@/pages/AdminPage'
import { AgendaPage } from '@/pages/AgendaPage'
import { CadastroPage } from '@/pages/CadastroPage'
import { ConfiguracoesPage } from '@/pages/ConfiguracoesPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { FinanceiroPage } from '@/pages/FinanceiroPage'
import { LoginPage } from '@/pages/LoginPage'
import { NovoPacientePage } from '@/pages/NovoPacientePage'
import { PacienteDetalhesPage } from '@/pages/PacienteDetalhesPage'
import { PacientesPage } from '@/pages/PacientesPage'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PrivacyProvider>
          <Routes>
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/cadastro" element={<CadastroPage />} />
            </Route>

            <Route element={<PrivateRoute />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/agenda" element={<AgendaPage />} />
                <Route path="/pacientes" element={<PacientesPage />} />
                <Route path="/pacientes/novo" element={<NovoPacientePage />} />
                <Route path="/pacientes/:id" element={<PacienteDetalhesPage />} />
                <Route path="/financeiro" element={<FinanceiroPage />} />
                <Route path="/configuracoes" element={<ConfiguracoesPage />} />
                <Route element={<AdminRoute />}>
                  <Route path="/admin" element={<AdminPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </PrivacyProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
