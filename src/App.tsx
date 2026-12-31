import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import {
  AdminRoute,
  isSecretaryProfile,
  PrivateRoute,
  PsychologistOnlyRoute,
  PublicOnlyRoute,
  RootHomeGate,
} from '@/components/auth/RouteGuards'
import { useAuth } from '@/contexts/AuthContext'
import { ClinicaEquipePage } from '@/pages/ClinicaEquipePage'
import { ConviteClinicaPage } from '@/pages/ConviteClinicaPage'
import { RecepcaoSecretariaPage } from '@/pages/RecepcaoSecretariaPage'
import { AppShell } from '@/components/layout/AppShell'
import { InactivityLockGuard } from '@/components/security/InactivityLockGuard'
import { AuthProvider } from '@/contexts/AuthContext'
import { PrivacyProvider } from '@/contexts/PrivacyContext'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { ToastProvider } from '@/contexts/ToastContext'
import { AdminPage } from '@/pages/AdminPage'
import { AgendamentoPublicoPage } from '@/pages/AgendamentoPublicoPage'
import { AgendaPage } from '@/pages/AgendaPage'
import { CadastroPage } from '@/pages/CadastroPage'
import { CantinhoLudicoPage } from '@/pages/CantinhoLudicoPage'
import { ColaboradoresPage } from '@/pages/ColaboradoresPage'
import { ColaboradorWorkspacePage } from '@/pages/ColaboradorWorkspacePage'
import { ConfiguracoesPage } from '@/pages/ConfiguracoesPage'
import { ConfirmarEmailPage } from '@/pages/ConfirmarEmailPage'
import { ConfirmarPresencaPage } from '@/pages/ConfirmarPresencaPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { EsqueciSenhaPage } from '@/pages/EsqueciSenhaPage'
import { FinanceiroPage } from '@/pages/FinanceiroPage'
import { GuiaPublicoPage } from '@/pages/GuiaPublicoPage'
import { JogoInternoPage } from '@/pages/JogoInternoPage'
import { JogoPublicoPage } from '@/pages/JogoPublicoPage'
import { LandingPage } from '@/pages/LandingPage'
import { LoginPage } from '@/pages/LoginPage'
import { MundoPsicologiaPage } from '@/pages/MundoPsicologiaPage'
import { NovoPacientePage } from '@/pages/NovoPacientePage'
import { PacienteDetalhesPage } from '@/pages/PacienteDetalhesPage'
import { PacientesPage } from '@/pages/PacientesPage'
import { PaginaPublicaPsicologoPage } from '@/pages/PaginaPublicaPsicologoPage'
import { PrivacidadePublicoPage } from '@/pages/PrivacidadePublicoPage'
import { QuemFazPublicoPage } from '@/pages/QuemFazPublicoPage'
import { RedefinirSenhaPage } from '@/pages/RedefinirSenhaPage'
import { RelatorioMensalPage } from '@/pages/RelatorioMensalPage'
import { SeedMktPage } from '@/pages/SeedMktPage'
import { SegurancaPublicoPage } from '@/pages/SegurancaPublicoPage'
import { TermosPublicoPage } from '@/pages/TermosPublicoPage'
import { VitrineDigitalPage } from '@/pages/VitrineDigitalPage'

const PUBLIC_INDEXABLE_PATHS = new Set([
  '/',
  '/agenda-para-psicologos',
  '/receita-saude-psicologos',
  '/prontuario-psicologico-online',
  '/cobranca-pacientes-psicologia',
  '/termos',
  '/privacidade',
  '/seguranca',
  '/quem-faz',
])

/**
 * Garante noindex/nofollow em todas as rotas de login, cadastro, agendamento de paciente,
 * confirmação de presença, jogos públicos e áreas privadas (nunca indexáveis pelo Google).
 * Nas 5 páginas públicas indexáveis, cada página gerencia seu próprio título, descrição e JSON-LD.
 */
function NonIndexableRouteSeoGuard() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (typeof document === 'undefined') return
    if (PUBLIC_INDEXABLE_PATHS.has(pathname)) return
    let meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'robots')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', 'noindex, nofollow')
  }, [pathname])

  return null
}

function RoleAwareHomePage() {
  const { psicologo } = useAuth()
  if (isSecretaryProfile(psicologo)) {
    return <RecepcaoSecretariaPage initialTab="agenda" />
  }
  return <DashboardPage />
}

function RoleAwareAgendaPage() {
  const { psicologo } = useAuth()
  if (isSecretaryProfile(psicologo)) {
    return <RecepcaoSecretariaPage initialTab="agenda" />
  }
  return <AgendaPage />
}

function RoleAwareFinanceiroPage() {
  const { psicologo } = useAuth()
  if (isSecretaryProfile(psicologo)) {
    return <RecepcaoSecretariaPage initialTab="pagamentos" />
  }
  return <FinanceiroPage />
}

export function App() {
  return (
    <BrowserRouter>
      <NonIndexableRouteSeoGuard />
      <AuthProvider>
        <ThemeProvider>
          <ToastProvider>
            <PrivacyProvider>
              <InactivityLockGuard>
              <Routes>
            {/* Raiz "/": página de vendas para visitantes deslogados; Dashboard ou Recepção para quem está logado */}
            <Route element={<RootHomeGate publicElement={<LandingPage />} />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<RoleAwareHomePage />} />
              </Route>
            </Route>

            {/* 4 páginas públicas de conteúdo para busca orgânica no Google */}
            <Route
              path="/agenda-para-psicologos"
              element={<GuiaPublicoPage slug="agenda-para-psicologos" />}
            />
            <Route
              path="/receita-saude-psicologos"
              element={<GuiaPublicoPage slug="receita-saude-psicologos" />}
            />
            <Route
              path="/prontuario-psicologico-online"
              element={<GuiaPublicoPage slug="prontuario-psicologico-online" />}
            />
            <Route
              path="/cobranca-pacientes-psicologia"
              element={<GuiaPublicoPage slug="cobranca-pacientes-psicologia" />}
            />

            {/* 4 páginas públicas de confiança e transparência (abertas sem login e indexáveis) */}
            <Route path="/termos" element={<TermosPublicoPage />} />
            <Route path="/privacidade" element={<PrivacidadePublicoPage />} />
            <Route path="/seguranca" element={<SegurancaPublicoPage />} />
            <Route path="/quem-faz" element={<QuemFazPublicoPage />} />

            {/* Página pública de agendamento online por psicólogo */}
            <Route path="/agendar/:slug" element={<AgendamentoPublicoPage />} />

            {/* Página pública de confirmação de presença em 1 clique por sessão */}
            <Route path="/confirmar/:codigo" element={<ConfirmarPresencaPage />} />

            {/* Página pública de convite individual para equipe de clínica */}
            <Route path="/convite-clinica/:token" element={<ConviteClinicaPage />} />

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
              <Route element={<PsychologistOnlyRoute />}>
                <Route path="/cantinho-ludico/:slug" element={<JogoInternoPage />} />
              </Route>

              <Route element={<AppShell />}>
                <Route path="/agenda" element={<RoleAwareAgendaPage />} />
                <Route path="/financeiro" element={<RoleAwareFinanceiroPage />} />
                <Route path="/colaboradores" element={<ColaboradoresPage />} />
                <Route
                  path="/colaboradores/workspace/:vinculoId"
                  element={<ColaboradorWorkspacePage />}
                />
                <Route path="/configuracoes" element={<ConfiguracoesPage />} />

                {/* Rotas clínicas e de gestão exclusivas para psicólogos (secretária nunca acessa prontuários!) */}
                <Route element={<PsychologistOnlyRoute />}>
                  <Route path="/pacientes" element={<PacientesPage />} />
                  <Route path="/pacientes/novo" element={<NovoPacientePage />} />
                  <Route path="/pacientes/:id" element={<PacienteDetalhesPage />} />
                  <Route path="/relatorio-mensal" element={<RelatorioMensalPage />} />
                  <Route path="/clinica" element={<ClinicaEquipePage />} />
                  <Route path="/cantinho-ludico" element={<CantinhoLudicoPage />} />
                  <Route path="/mundo-da-psicologia" element={<MundoPsicologiaPage />} />
                  <Route path="/seedmkt" element={<SeedMktPage />} />
                  <Route path="/vitrine-digital" element={<VitrineDigitalPage />} />
                  <Route element={<AdminRoute />}>
                    <Route path="/admin" element={<AdminPage />} />
                  </Route>
                </Route>
              </Route>
            </Route>

            {/* Página pública opt-in do psicólogo (gimpsique.com.br/nome-dele) */}
            <Route path="/:slug" element={<PaginaPublicaPsicologoPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              </InactivityLockGuard>
            </PrivacyProvider>
          </ToastProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
