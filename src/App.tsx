import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import {
  AdminRoute,
  PrivateRoute,
  PublicOnlyRoute,
  RootHomeGate,
} from '@/components/auth/RouteGuards'
import { AppShell } from '@/components/layout/AppShell'
import { InactivityLockGuard } from '@/components/security/InactivityLockGuard'
import { AuthProvider } from '@/contexts/AuthContext'
import { PrivacyProvider } from '@/contexts/PrivacyContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { AdminPage } from '@/pages/AdminPage'
import { AgendamentoPublicoPage } from '@/pages/AgendamentoPublicoPage'
import { AgendaPage } from '@/pages/AgendaPage'
import { CadastroPage } from '@/pages/CadastroPage'
import { CantinhoLudicoPage } from '@/pages/CantinhoLudicoPage'
import { ConfiguracoesPage } from '@/pages/ConfiguracoesPage'
import { ConfirmarEmailPage } from '@/pages/ConfirmarEmailPage'
import { ConfirmarPresencaPage } from '@/pages/ConfirmarPresencaPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { EsqueciSenhaPage } from '@/pages/EsqueciSenhaPage'
import { FinanceiroPage } from '@/pages/FinanceiroPage'
import { JogoInternoPage } from '@/pages/JogoInternoPage'
import { JogoPublicoPage } from '@/pages/JogoPublicoPage'
import { LandingPage } from '@/pages/LandingPage'
import { LoginPage } from '@/pages/LoginPage'
import { NovoPacientePage } from '@/pages/NovoPacientePage'
import { PacienteDetalhesPage } from '@/pages/PacienteDetalhesPage'
import { PacientesPage } from '@/pages/PacientesPage'
import { RedefinirSenhaPage } from '@/pages/RedefinirSenhaPage'
import { SeedMktPage } from '@/pages/SeedMktPage'
import { VitrineDigitalPage } from '@/pages/VitrineDigitalPage'

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <PrivacyProvider>
            <InactivityLockGuard>
              <Routes>
            {/* Raiz "/": página de vendas para visitantes deslogados; Dashboard para quem está logado */}
            <Route element={<RootHomeGate publicElement={<LandingPage />} />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<DashboardPage />} />
              </Route>
            </Route>

            {/* Página pública de agendamento online por psicólogo */}
            <Route path="/agendar/:slug" element={<AgendamentoPublicoPage />} />

            {/* Página pública de confirmação de presença em 1 clique por sessão */}
            <Route path="/confirmar/:codigo" element={<ConfirmarPresencaPage />} />

            {/* Rotas públicas exatas dos 3 jogos calmos do Cantinho Lúdico (sem login e sem dados clínicos) */}
            <Route
              path="/jogos/detetives-das-emocoes"
              element={<JogoPublicoPage fixedSlug="detetives-das-emocoes" />}
            />
            <Route
              path="/jogos/minha-rotina-meu-caminho"
              element={<JogoPublicoPage fixedSlug="minha-rotina-meu-caminho" />}
            />
            <Route
              path="/jogos/memoria-em-missao"
              element={<JogoPublicoPage fixedSlug="memoria-em-missao" />}
            />
            {/* Qualquer outro caminho em /jogos/* cai em tela calma sem abrir áreas internas */}
            <Route path="/jogos/*" element={<JogoPublicoPage />} />

            {/* Confirmação de e-mail por código de 6 dígitos após cadastro */}
            <Route path="/confirmar-email" element={<ConfirmarEmailPage />} />

            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/cadastro" element={<CadastroPage />} />
              <Route path="/esqueci-senha" element={<EsqueciSenhaPage />} />
              <Route path="/redefinir-senha" element={<RedefinirSenhaPage />} />
            </Route>

            <Route element={<PrivateRoute />}>
              {/* Modo tela limpa do jogo durante a sessão (sem sidebar distraindo a criança) */}
              <Route path="/cantinho-ludico/:slug" element={<JogoInternoPage />} />

              <Route element={<AppShell />}>
                <Route path="/agenda" element={<AgendaPage />} />
                <Route path="/pacientes" element={<PacientesPage />} />
                <Route path="/pacientes/novo" element={<NovoPacientePage />} />
                <Route path="/pacientes/:id" element={<PacienteDetalhesPage />} />
                <Route path="/financeiro" element={<FinanceiroPage />} />
                <Route path="/configuracoes" element={<ConfiguracoesPage />} />
                <Route path="/cantinho-ludico" element={<CantinhoLudicoPage />} />
                <Route path="/seedmkt" element={<SeedMktPage />} />
                <Route path="/vitrine-digital" element={<VitrineDigitalPage />} />
                <Route element={<AdminRoute />}>
                  <Route path="/admin" element={<AdminPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </InactivityLockGuard>
          </PrivacyProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
