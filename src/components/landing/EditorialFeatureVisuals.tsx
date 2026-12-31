import { useEffect, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileEdit,
  Link2,
  Lock,
  Minus,
  Puzzle,
  ShieldCheck,
  VolumeX,
} from 'lucide-react'
import { JogoCapaSvg } from '@/components/jogos/GameIllustrations'
import {
  BrowserStageFrame,
  ProntuarioSceneFrame,
} from '@/components/landing/CinematicProductFrames'
import { JOGOS_CATALOGO } from '@/data/jogos/catalogo'
import { cn } from '@/lib/utils'

/* ============================================================================
   1. Frase de impacto com final que muda, sem piscar e sem mudar altura
   ============================================================================ */
const HERO_ENDINGS = [
  'sem planilha,',
  'com a agenda organizada,',
  'com o dinheiro sob controle,',
  'com prontuário seguro,',
  'com lembrete automático,',
  'com jogos pros seus pacientes,',
] as const

export function HeroRotatingHeadline() {
  const [activeIdx, setActiveIdx] = useState(0)
  const containerRef = useRef<HTMLHeadingElement | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    let visible = true
    let timerId = 0

    const startTimer = () => {
      if (timerId) return
      timerId = window.setInterval(() => {
        if (!visible || document.hidden) return
        setActiveIdx((prev) => (prev + 1) % HERO_ENDINGS.length)
      }, 5800)
    }

    const stopTimer = () => {
      if (!timerId) return
      window.clearInterval(timerId)
      timerId = 0
    }

    const el = containerRef.current
    const observer =
      el && typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              visible = Boolean(entries[0]?.isIntersecting)
              if (visible) startTimer()
              else stopTimer()
            },
            { threshold: 0.1 },
          )
        : null

    if (el && observer) observer.observe(el)
    startTimer()

    return () => {
      stopTimer()
      observer?.disconnect()
    }
  }, [])

  return (
    <h1
      ref={containerRef}
      className="font-display text-[2rem] leading-[1.22] font-extrabold tracking-[-0.015em] text-white sm:text-5xl sm:leading-[1.18] lg:text-[3.9rem] lg:leading-[1.12]"
      style={{ wordSpacing: '0.18em' }}
    >
      <span className="block">Sua clínica inteira,</span>

      {/* Todas as variações ocupam a mesma célula de grid: altura 100% fixa, zero salto */}
      <span className="relative my-2 sm:my-3 grid place-items-center" aria-live="polite">
        {HERO_ENDINGS.map((phrase, idx) => {
          const isCurrent = idx === activeIdx
          return (
            <span
              key={phrase}
              aria-hidden={!isCurrent}
              className={cn(
                'col-start-1 row-start-1 text-[#7DB2FF] transition-all duration-700 ease-out will-change-[opacity,transform]',
                isCurrent
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 translate-y-2 pointer-events-none select-none',
              )}
            >
              {phrase}
            </span>
          )
        })}
      </span>

      <span className="block text-white">no GimPsique.</span>
    </h1>
  )
}

/* ============================================================================
   2. Comparação Editorial Antes × Depois (Planilha solta × GimPsique)
   ============================================================================ */
const COMPARISON_ROWS = [
  {
    tema: 'Agenda e confirmações',
    antes: 'Anotar horário em papel ou planilha e lembrar cada paciente na mão.',
    depois:
      'Agenda com agendamento online, lembrete automático por e-mail 24h antes com confirmação em 1 clique e mensagem de WhatsApp pronta pra você revisar e enviar.',
  },
  {
    tema: 'Prontuário e sigilo',
    antes: 'Arquivos espalhados no computador, misturando evolução oficial com anotações pessoais.',
    depois:
      'Prontuário padrão CFP separado das anotações privadas, Modo Privacidade real em 1 clique e isolamento total por conta.',
  },
  {
    tema: 'Financeiro e Receita Saúde',
    antes: 'Somar sessão paga na calculadora e digitar recibo um por um no e-CAC todo mês.',
    depois:
      'Controle claro de recebido, pendente e previsão, cobrança gentil preparada com sua Chave Pix e arquivo CSV oficial do Receita Saúde em lote (sem senha gov.br).',
  },
  {
    tema: 'Materiais e pacientes infantis',
    antes: 'Procurar PDF genérico ou site cheio de propaganda pra mostrar na sessão.',
    depois:
      'Documentos e materiais com rascunho de IA revisado por você e Cantinho Lúdico com jogos calmos (incluindo foco em TEA) pra sessão ou link pra casa.',
  },
] as const

export function AntesDepoisComparison() {
  return (
    <div className="overflow-hidden rounded-3xl border border-[#DDD7CC] bg-white">
      <div className="grid grid-cols-1 md:grid-cols-2 border-b border-[#E7E2D8]">
        <div className="bg-[#F3EFE7] px-5 py-4 sm:px-7">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-stone-500">
            Antes
          </p>
          <p className="mt-1 font-display text-base sm:text-lg font-bold text-stone-700">
            Planilhas, cadernos e ferramentas soltas
          </p>
        </div>
        <div className="bg-white px-5 py-4 sm:px-7 border-t md:border-t-0 md:border-l border-[#E7E2D8]">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2563EB]">
            Com o GimPsique
          </p>
          <p className="mt-1 font-display text-base sm:text-lg font-bold text-[#132E53]">
            Tudo conectado no mesmo consultório digital
          </p>
        </div>
      </div>

      <div className="divide-y divide-[#ECE7DE]">
        {COMPARISON_ROWS.map((row) => (
          <div key={row.tema} className="grid grid-cols-1 md:grid-cols-2">
            <div className="bg-[#FAF8F4]/70 px-5 py-4 sm:px-7 sm:py-5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                {row.tema}
              </p>
              <div className="flex items-start gap-2.5 text-sm text-stone-600 leading-relaxed">
                <Minus className="mt-1 h-4 w-4 shrink-0 text-stone-400" />
                <span>{row.antes}</span>
              </div>
            </div>

            <div className="bg-white px-5 py-4 sm:px-7 sm:py-5 md:border-l border-[#ECE7DE] space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] md:hidden">
                No GimPsique
              </p>
              <div className="flex items-start gap-2.5 text-sm font-medium text-[#132E53] leading-relaxed">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                  <Check className="h-3.5 w-3.5" />
                </span>
                <span>{row.depois}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ============================================================================
   3. Lista viva ligada ao rolar: Prontuário, Modo Privacidade real e IA
   ============================================================================ */
type ClinicalStepId = 'prontuario' | 'privacidade' | 'ia'

const CLINICAL_STEPS: {
  id: ClinicalStepId
  num: string
  tag: string
  title: string
  description: string
}[] = [
  {
    id: 'prontuario',
    num: '01',
    tag: 'Prontuário CFP',
    title: 'Evolução oficial de um lado. Notas privadas trancadas do outro.',
    description:
      'Registre evoluções no padrão CFP nº 001/2009, acompanhe o gráfico de Humor × Ansiedade e mantenha suas anotações privadas separadas, ocultas por padrão e isoladas por conta no banco.',
  },
  {
    id: 'privacidade',
    num: '02',
    tag: 'Modo Privacidade',
    title: 'Um clique para proteger a tela durante a sessão.',
    description:
      'Quando o Modo Privacidade está ligado, nomes, queixas e valores são substituídos por marcadores neutros em todas as telas, revelando apenas quando você desligar explicitamente.',
  },
  {
    id: 'ia',
    num: '03',
    tag: 'Documentos com IA',
    title: 'Rascunhos clínicos sempre sob a sua revisão.',
    description:
      'A IA ajuda a escrever documentos do paciente. Você lê, ajusta e só salva se aprovar. Nada é enviado sem a sua revisão.',
  },
]

function LivePrivacyStageFrame() {
  const [privacyOn, setPrivacyOn] = useState(true)

  return (
    <BrowserStageFrame
      activeNav="pacientes"
      surface="light"
      pageTitle="Pacientes"
      pageSubtitle="Gestão de prontuários, status e anamnese"
      badge={
        <button
          type="button"
          onClick={() => setPrivacyOn((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
            privacyOn
              ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
          )}
        >
          {privacyOn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{privacyOn ? 'Privacidade Ativa' : 'Privacidade'}</span>
        </button>
      }
    >
      <div className="space-y-3 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-display text-sm font-bold text-slate-900">Pacientes ativos</p>
            <p className="text-[11px] text-slate-500">
              Clique em &ldquo;Privacidade Ativa&rdquo; acima para testar agora
            </p>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold',
              privacyOn
                ? 'bg-[#132E53] text-white'
                : 'bg-slate-100 text-slate-600',
            )}
          >
            <ShieldCheck className="h-3 w-3" />
            {privacyOn ? 'Dados ocultos na tela' : 'Exibição normal'}
          </span>
        </div>

        <div className="space-y-2">
          {[
            {
              iniciais: 'MC',
              nome: 'Mariana Costa',
              queixa: 'Sobrecarga no trabalho e insônia',
              ultima: '14/12/2026',
              proxima: '21/12/2026',
            },
            {
              iniciais: 'RM',
              nome: 'Rafael Mendes',
              queixa: 'Ansiedade em apresentações',
              ultima: '10/12/2026',
              proxima: '17/12/2026',
            },
            {
              iniciais: 'BA',
              nome: 'Beatriz Almeida',
              queixa: 'Transição de carreira e rotina',
              ultima: '08/12/2026',
              proxima: '15/12/2026',
            },
          ].map((pac, i) => (
            <div
              key={pac.nome}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-2xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-blue-800 ring-1 ring-blue-200/70">
                  {privacyOn ? '••' : pac.iniciais}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p
                      className={cn(
                        'text-xs font-bold',
                        privacyOn ? 'text-slate-500 italic select-none' : 'text-slate-900',
                      )}
                    >
                      {privacyOn ? `Paciente oculto #${i + 1}` : pac.nome}
                    </p>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      Ativo
                    </span>
                  </div>
                  <p
                    className={cn(
                      'mt-0.5 text-[11px]',
                      privacyOn ? 'text-slate-400 italic select-none' : 'text-slate-600',
                    )}
                  >
                    {privacyOn
                      ? 'Queixa e informações clínicas ocultas (Modo Privacidade)'
                      : pac.queixa}
                  </p>
                </div>
              </div>
              <div className="text-[10.5px] text-slate-500 sm:text-right shrink-0">
                <p className="font-medium text-slate-700">Última sessão: {pac.ultima}</p>
                <p className="font-medium text-blue-700">Próxima sessão: {pac.proxima}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </BrowserStageFrame>
  )
}

function LiveAiReviewStageFrame() {
  return (
    <BrowserStageFrame
      activeNav="pacientes"
      surface="light"
      pageTitle="Perfil do Paciente"
      pageSubtitle="Prontuário CFP, evolução emocional e documentos"
      badge={
        <span className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-[#EFF6FF] px-2.5 py-1 text-[10.5px] font-bold text-[#132E53]">
          <FileEdit className="h-3.5 w-3.5 text-[#2563EB]" />
          Revisão obrigatória
        </span>
      }
    >
      <div className="space-y-3 text-left">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs text-[11px] font-semibold">
          <span className="rounded-xl px-2.5 py-1 text-slate-600">Resumo</span>
          <span className="rounded-xl px-2.5 py-1 text-slate-600">Sessões & Prontuário</span>
          <span className="rounded-xl bg-blue-700 px-2.5 py-1 text-white shadow-2xs">
            Documentos
          </span>
          <span className="rounded-xl px-2.5 py-1 text-slate-600">Materiais</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-display text-sm font-bold text-slate-900">
              Rascunho de documento do paciente
            </p>
            <p className="text-[11px] text-slate-500">
              A IA ajuda a escrever documentos do paciente. Você lê, ajusta e só salva se aprovar.
            </p>
          </div>
          <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
            Aguardando sua revisão
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 space-y-2 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Texto editável antes de salvar
          </p>
          <p className="text-xs leading-relaxed text-slate-700">
            Em acompanhamento psicológico semanal, foram trabalhadas estratégias práticas de
            organização da rotina e identificação de sinais de sobrecarga ao longo da semana...
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900">
            <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            Nada é salvo nem enviado sem a sua aprovação.
          </span>
          <span className="rounded-xl bg-[#2563EB] px-3 py-1.5 text-[11px] font-bold text-white">
            Aprovar e salvar
          </span>
        </div>
      </div>
    </BrowserStageFrame>
  )
}

export function ScrollLinkedClinicalShowcase() {
  const [activeId, setActiveId] = useState<ClinicalStepId>('prontuario')
  const stepRefs = useRef<Record<ClinicalStepId, HTMLButtonElement | null>>({
    prontuario: null,
    privacidade: null,
    ia: null,
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return
    // No desktop, destaca automaticamente o item em leitura ao rolar
    const mq = window.matchMedia('(min-width: 1024px)')
    if (!mq.matches) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntry = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        const id = visibleEntry?.target.getAttribute('data-step-id') as ClinicalStepId | null
        if (id) setActiveId(id)
      },
      { rootMargin: '-30% 0px -45% 0px', threshold: [0.3, 0.6] },
    )

    Object.values(stepRefs.current).forEach((el) => {
      if (el) observer.observe(el)
    })

    return () => observer.disconnect()
  }, [])

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      {/* Coluna esquerda: lista viva (muda com o rolar no desktop e responde ao toque no celular) */}
      <div className="lg:col-span-5 space-y-3">
        {CLINICAL_STEPS.map((step) => {
          const isActive = activeId === step.id
          return (
            <button
              key={step.id}
              type="button"
              data-step-id={step.id}
              ref={(el) => {
                stepRefs.current[step.id] = el
              }}
              onClick={() => setActiveId(step.id)}
              className={cn(
                'w-full text-left rounded-2xl border p-5 sm:p-6 transition-all duration-200 cursor-pointer',
                isActive
                  ? 'border-[#132E53] bg-white shadow-[0_14px_36px_-22px_rgba(19,46,83,0.28)]'
                  : 'border-[#E5DFD5] bg-[#FAF8F4]/70 hover:border-[#C9C1B4] hover:bg-white/80',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'text-[11px] font-bold uppercase tracking-[0.16em]',
                    isActive ? 'text-[#2563EB]' : 'text-stone-500',
                  )}
                >
                  {step.num} · {step.tag}
                </span>
                <span
                  className={cn(
                    'h-2 w-2 rounded-full transition-colors',
                    isActive ? 'bg-[#2563EB]' : 'bg-stone-300',
                  )}
                />
              </div>
              <h3 className="mt-2 font-display text-lg sm:text-xl font-bold text-[#132E53] leading-snug">
                {step.title}
              </h3>
              <p className="mt-2 text-sm text-stone-600 leading-relaxed">{step.description}</p>
            </button>
          )
        })}
      </div>

      {/* Coluna direita: tela fiel do sistema acompanha a leitura */}
      <div className="lg:col-span-7 lg:sticky lg:top-24">
        {activeId === 'prontuario' && <ProntuarioSceneFrame />}
        {activeId === 'privacidade' && <LivePrivacyStageFrame />}
        {activeId === 'ia' && <LiveAiReviewStageFrame />}
      </div>
    </div>
  )
}

/* ============================================================================
   4. Vitrine do Cantinho Lúdico (jogos calmos com foco em TEA, SVGs próprios)
   ============================================================================ */
export function CantinhoLudicoSpotlight() {
  return (
    <div className="rounded-3xl border border-[#DDD7CC] bg-white p-6 sm:p-8 lg:p-10 space-y-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7 space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3.5 py-1 text-xs font-bold text-[#132E53]">
            <Puzzle className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Cantinho Lúdico, incluído no sistema</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-[#132E53] leading-[1.1]">
            Jogos calmos pra criança e adolescente, na sessão ou em casa.
          </h2>
          <p className="text-base text-stone-600 leading-relaxed">
            Pensado também para pacientes com TEA: visual limpo, cores calmas, botões grandes e
            atividades que exercitam emoções, rotina e memória, sem nunca punir erros.
          </p>
        </div>

        <div className="lg:col-span-5 flex flex-wrap gap-2 lg:justify-end">
          {[
            { icon: VolumeX, text: 'Som desligado por padrão' },
            { icon: CheckCircle2, text: 'Sem cronômetro e sem derrota' },
            { icon: Link2, text: 'Link pra casa sem dado clínico' },
          ].map(({ icon: Icon, text }) => (
            <span
              key={text}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E0D6] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#132E53]"
            >
              <Icon className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
              <span>{text}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Os 3 jogos reais em formato horizontal limpo com SVGs próprios */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {JOGOS_CATALOGO.map((jogo) => (
          <div
            key={jogo.slug}
            className="flex flex-col justify-between rounded-2xl border border-[#E5DFD5] bg-[#FAF8F4]/70 p-4 sm:p-5 space-y-3"
          >
            <div className="space-y-3">
              <JogoCapaSvg slug={jogo.slug} className="h-28 w-full" />
              <div>
                <h3 className="font-display text-base font-extrabold text-[#132E53]">
                  {jogo.nome}
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {jogo.descricaoCurta}
                </p>
              </div>
            </div>
            <p className="text-[11px] font-semibold text-[#2563EB]">
              Nível configurável (Fácil / Normal) • Link público pra casa
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
