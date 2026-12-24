import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Calendar,
  DatabaseBackup,
  Download,
  EyeOff,
  Gamepad2,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Timer,
  Users,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import {
  PublicSiteFooter,
  PublicSiteHeader,
  PublicTrustCrossLinks,
} from '@/components/public/PublicSiteChrome'
import { SITE_CONFIG, getSupportWhatsAppUrl } from '@/config/siteConfig'
import { usePageSeo } from '@/lib/seo'

const PROTECTION_PILLARS = [
  {
    icon: KeyRound,
    title: 'Senhas criptografadas',
    description:
      'Sua senha nunca é salva em texto aberto. Ela passa por criptografia forte antes de ser guardada, com checagem de força no cadastro e na redefinição — nem a administração do sistema consegue ver sua senha.',
  },
  {
    icon: Smartphone,
    title: 'Verificação em duas etapas (2FA)',
    description:
      'Além da senha, você pode ativar códigos temporários de 6 dígitos em aplicativo autenticador (como Google Authenticator ou Authy), com códigos de recuperação de uso único. Na conta administrativa, o 2FA é obrigatório.',
  },
  {
    icon: Timer,
    title: 'Trava automática por inatividade',
    description:
      'Se você sair da mesa ou deixar a tela aberta, o sistema avisa 1 minuto antes e tranca o conteúdo após o tempo escolhido (padrão de 15 minutos, ajustável entre 5, 10, 15 ou 30 minutos). Ao digitar sua senha, tudo volta exatamente onde estava. Também há opção de encerrar a sessão automaticamente após um tempo maior parado.',
  },
  {
    icon: Users,
    title: 'Cada profissional só vê os próprios dados',
    description:
      'O isolamento entre contas é aplicado diretamente no banco de dados. Cada psicóloga ou psicólogo enxerga apenas os próprios pacientes, agenda, prontuários e financeiro — nunca os registros de outra conta.',
  },
  {
    icon: EyeOff,
    title: 'Prontuário fechado para terceiros e Modo Privacidade',
    description:
      'Evoluções clínicas, anotações privadas e indicadores emocionais nunca são visíveis para o dono do sistema, para colegas de clínica nem para o acesso de secretária/recepção. E com um clique no Modo Privacidade, nomes, queixas e valores somem da tela e do código da página.',
  },
  {
    icon: DatabaseBackup,
    title: 'Backup diário criptografado fora do banco principal',
    description: `Todos os dias em horário calmo, o sistema gera uma cópia criptografada do banco guardada em infraestrutura separada do banco principal, mantendo várias cópias recentes (até 14 dias). A restauração já foi testada de verdade em ambiente isolado sem tocar nos dados reais — último teste de restauração realizado em ${SITE_CONFIG.backupLastRestoreTestAt}.`,
  },
  {
    icon: Bell,
    title: 'Aviso de login novo',
    description:
      'Acessos administrativos e eventos sensíveis de segurança geram registro com data e horário e enviam aviso por e-mail para identificar qualquer atividade inesperada rapidamente.',
  },
  {
    icon: Activity,
    title: 'Vigia automático de disponibilidade',
    description:
      'Um monitoramento periódico acompanha os serviços essenciais (site, banco de dados, envio de e-mails e pagamentos) e avisa o responsável assim que algo sai do ar e também quando volta ao normal.',
  },
  {
    icon: Download,
    title: 'Exportação completa para sair quando quiser',
    description:
      'Seus dados são seus. Em Configurações → Segurança → Meus dados, você baixa sua lista de pacientes, histórico de sessões, prontuários e lançamentos financeiros (planilha Excel e JSON) a qualquer hora — além de poder programar lembretes ou envio de backup no intervalo que preferir.',
  },
  {
    icon: Gamepad2,
    title: 'Cantinho Lúdico pensado para proteger crianças',
    description:
      'O link "fazer em casa" dos jogos abre direto sem exigir login, sem pedir nenhum dado da criança, sem exibir nome de paciente ou dado clínico, sem chat, sem anúncios, sem links externos e sem promessa de tratamento, melhora ou diagnóstico.',
  },
] as const

export function SegurancaPublicoPage() {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const whatsAppUrl = getSupportWhatsAppUrl(
    'Olá, Kevin! Li a página de Segurança do GimPsique e gostaria de tirar uma dúvida.',
  )

  usePageSeo({
    title: 'Segurança e Sigilo Clínico | GimPsique — Sistema para Psicólogos',
    description:
      'Como o GimPsique protege seus dados e prontuários: senhas criptografadas, 2FA, trava por inatividade, isolamento por conta, backup diário criptografado com restauração testada e exportação completa.',
    canonicalPath: '/seguranca',
    robots: 'index, follow',
    ogType: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Segurança e Sigilo no GimPsique',
      url: `${SITE_CONFIG.siteUrl}/seguranca`,
      dateModified: SITE_CONFIG.legalUpdatedIso,
      inLanguage: 'pt-BR',
      isPartOf: {
        '@type': 'WebSite',
        name: SITE_CONFIG.brandName,
        url: `${SITE_CONFIG.siteUrl}/`,
      },
    },
  })

  return (
    <div
      style={{ colorScheme: 'light only' }}
      className="min-h-screen overflow-x-clip bg-[#FAF8F4] text-[#132E53] antialiased selection:bg-[#DBEAFE] selection:text-[#132E53]"
    >
      <PublicSiteHeader activePath="/seguranca" />

      <main className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        <nav
          aria-label="Navegação estrutural"
          className="flex flex-wrap items-center gap-2 text-xs text-stone-500"
        >
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Página inicial do GimPsique
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-stone-700 font-medium">Segurança</span>
        </nav>

        {/* Abertura editorial */}
        <header className="space-y-4 max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-[#EFF6FF] px-3.5 py-1 text-xs font-bold text-[#1D4ED8]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Proteção em camadas, explicada sem jargão</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.12]">
            Como o {SITE_CONFIG.brandName} protege seus dados e o sigilo do seu consultório
          </h1>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
            Quem trabalha com psicologia lida com histórias sensíveis todos os dias. Por isso
            preferimos explicar em português simples exatamente o que fazemos hoje para proteger sua
            conta — sem promessas exageradas e sem esconder como tudo funciona.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-[#DDD7CC] bg-white px-4 py-3 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#132E53]">
              <Calendar className="h-3.5 w-3.5 text-[#2563EB]" />
              Atualizado em {SITE_CONFIG.legalUpdatedAt}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <DatabaseBackup className="h-3.5 w-3.5 text-emerald-600" />
              Último teste real de restauração de backup: {SITE_CONFIG.backupLastRestoreTestAt}
            </span>
          </div>
        </header>

        {/* Grade das 10 camadas reais de proteção */}
        <section aria-label="Camadas de proteção do GimPsique" className="space-y-5">
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#132E53]">
            O que protege a sua conta hoje
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {PROTECTION_PILLARS.map((item) => {
              const Icon = item.icon
              return (
                <article
                  key={item.title}
                  className="rounded-2xl border border-[#DDD7CC] bg-white p-5 sm:p-6 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="font-display text-base font-bold text-[#132E53] leading-snug pt-1">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm text-stone-600 leading-relaxed">{item.description}</p>
                </article>
              )
            })}
          </div>
        </section>

        {/* Compromisso honesto — sem promessas irreais */}
        <section className="rounded-3xl border border-[#DDD7CC] bg-white p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200/80">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div className="space-y-2">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#132E53]">
                O que nós não prometemos (transparência acima de tudo)
              </h2>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed">
                Nenhum serviço conectado à internet é 100% imune a falhas ou ataques, e nós nunca
                usamos frases prontas como "sistema inviolável", nem exibimos selos de auditoria ou
                certificações externas que não possuímos.
              </p>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed">
                O nosso compromisso é prático: aplicar boas camadas reais de proteção no código e
                no banco de dados, nunca acessar prontuários de pacientes, manter backups testados
                fora do banco principal, dar a você o controle total para exportar seus dados e
                agir com transparência e rapidez se qualquer imprevisto acontecer.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F4] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs sm:text-sm">
            <div className="flex items-start gap-2.5 text-stone-700">
              <Lock className="h-4 w-4 shrink-0 text-[#2563EB] mt-0.5" />
              <span>
                Viu algo suspeito ou tem alguma dúvida sobre segurança ou LGPD? Escreva direto para{' '}
                <a
                  href={`mailto:${SITE_CONFIG.supportEmail}`}
                  className="font-semibold text-[#132E53] underline underline-offset-2 hover:text-[#2563EB]"
                >
                  {SITE_CONFIG.supportEmail}
                </a>
                .
              </span>
            </div>
            <Link
              to="/privacidade"
              className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] shrink-0"
            >
              Ler Política de Privacidade →
            </Link>
          </div>
        </section>

        {/* Chamada discreta */}
        <section className="rounded-3xl bg-[#132E53] p-6 sm:p-8 text-white flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Quer conhecer na prática sem compromisso?
            </h2>
            <p className="text-sm text-blue-100/90 leading-relaxed">
              Teste o {SITE_CONFIG.brandName} completo por {SITE_CONFIG.trialDays} dias grátis sem
              cartão de crédito. Depois, R$ 49,00/mês por acesso, sem fidelidade.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
            <Link
              to="/cadastro"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-extrabold text-[#132E53] hover:bg-[#EFF6FF] transition-colors"
            >
              <span>Testar {SITE_CONFIG.trialDays} dias grátis</span>
              <ArrowRight className="h-4 w-4 text-[#2563EB]" />
            </Link>
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
            >
              <WhatsAppLogo className="h-4 w-4 text-emerald-300" />
              <span>Falar no WhatsApp</span>
            </a>
          </div>
        </section>

        <PublicTrustCrossLinks currentPath="/seguranca" />
      </main>

      <PublicSiteFooter />
    </div>
  )
}
