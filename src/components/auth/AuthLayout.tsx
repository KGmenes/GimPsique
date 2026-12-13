import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FileCheck2, Lock, Sparkles, ShieldCheck } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'

interface AuthLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
}

const pillars = [
  {
    icon: FileCheck2,
    title: 'Prontuário padrão CFP',
    description: 'Separação nativa entre evolução oficial do prontuário e anotações privadas sigilosas.',
  },
  {
    icon: Lock,
    title: 'Privacidade & LGPD com RLS',
    description: 'Isolamento total de dados por profissional no banco e Modo Privacidade em 1 clique.',
  },
  {
    icon: Sparkles,
    title: 'Assistente Clínico com IA',
    description: 'Apoio ético e anonimizado para planos terapêuticos, atividades e organização de evoluções.',
  },
]

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen w-full bg-white lg:grid lg:grid-cols-12">
      {/* Painel institucional azul clínico */}
      <aside className="relative hidden lg:col-span-5 xl:col-span-5 lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-950 via-blue-800 to-blue-600 p-10 xl:p-12 text-white">
        <div className="gp-grid-pattern pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-blue-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-sky-300/15 blur-3xl" />

        <div className="relative z-10">
          <GimPsiqueLogo variant="light" size="xl" />
        </div>

        <div className="relative z-10 my-auto py-10 space-y-8">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1.5 text-xs font-medium text-blue-100 ring-1 ring-white/20 backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-200" />
              Plataforma profissional para consultórios de psicologia
            </span>
            <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight tracking-tight text-white">
              Gestão clínica com clareza, ética e serenidade.
            </h1>
            <p className="text-sm xl:text-base leading-relaxed text-blue-100/90 max-w-md">
              Organize pacientes, agenda, prontuários, evolução emocional e financeiro em um único
              ambiente seguro feito sob medida para profissionais de psicologia.
            </p>
          </div>

          <div className="space-y-3.5">
            {pillars.map(({ icon: Icon, title: itemTitle, description }) => (
              <div
                key={itemTitle}
                className="flex items-start gap-3.5 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-xs"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-blue-100">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">{itemTitle}</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-blue-100/80">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-5 text-xs text-blue-100/75">
          <span>© {new Date().getFullYear()} GimPsique</span>
          <span>Dados protegidos em nuvem • Brasil</span>
        </div>
      </aside>

      {/* Painel do formulário em branco limpo */}
      <main className="flex min-h-screen flex-col px-6 py-8 sm:px-10 sm:py-10 lg:col-span-7 xl:col-span-7 bg-slate-50/50 lg:bg-white">
        <div className="mx-auto my-auto w-full max-w-md">
          <div className="mb-7 flex justify-center lg:justify-start">
            <Link to="/" aria-label="Voltar para a página inicial do GimPsique" className="inline-flex shrink-0">
              <GimPsiqueLogo size="lg" />
            </Link>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-7 sm:p-9 shadow-sm lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            <div className="mb-7 space-y-1.5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {title}
              </h2>
              <p className="text-sm text-slate-500 leading-relaxed">{subtitle}</p>
            </div>

            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
