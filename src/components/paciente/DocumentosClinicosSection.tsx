import { useState } from 'react'
import { ChevronDown, ChevronUp, FileCheck2, FileText, Printer, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { printDeclaracaoComparecimento } from '@/lib/printDocuments'
import { formatShortDatePtBr } from '@/lib/utils'
import type { DocumentoClinico, Paciente, TipoDocumentoClinico } from '@/types/database'

interface DocumentosClinicosSectionProps {
  paciente: Paciente
  documentos: DocumentoClinico[]
}

const tipoLabels: Record<TipoDocumentoClinico, string> = {
  plano_terapeutico: 'Plano Terapêutico',
  atividade_terapeutica: 'Atividade Terapêutica',
  declaracao_comparecimento: 'Declaração de Comparecimento',
  atestado_psicologico: 'Atestado Psicológico',
  relatorio_psicologico: 'Relatório Psicológico',
  resumo_evolutivo: 'Resumo Evolutivo',
}

export function DocumentosClinicosSection({
  paciente,
  documentos,
}: DocumentosClinicosSectionProps) {
  const { psicologo } = useAuth()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showDeclaracaoBox, setShowDeclaracaoBox] = useState(false)
  const [declData, setDeclData] = useState(() => new Date().toISOString().slice(0, 10))
  const [declInicio, setDeclInicio] = useState('14:00')
  const [declFim, setDeclFim] = useState('14:50')
  const [declFinalidade, setDeclFinalidade] = useState('apresentação no trabalho ou instituição de ensino')

  function handleEmitirDeclaracao() {
    printDeclaracaoComparecimento({
      psicologo,
      paciente,
      dataSessaoIso: declData,
      horarioInicio: declInicio,
      horarioFim: declFim,
      finalidade: declFinalidade,
    })
  }

  return (
    <div className="space-y-6">
      {/* Banner de Ações: Assistente IA (Prompt 6) + Declaração PDF (ativo agora!) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-blue-200/80 bg-gradient-to-br from-blue-950 via-blue-800 to-blue-700 text-white">
          <CardContent className="p-6 flex flex-col justify-between h-full gap-4">
            <div className="space-y-2">
              <Badge className="bg-white/15 text-blue-50 ring-white/25">
                <Sparkles className="h-3.5 w-3.5" />
                Gemini Clínico Anonimizado • Prompt 6
              </Badge>
              <h3 className="font-display text-xl font-bold">Assistente Clínico com IA</h3>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                Gere planos terapêuticos estruturados, atividades entre sessões alinhadas à sua
                abordagem e organize rascunhos de evolução sem expor dados pessoais do paciente.
              </p>
            </div>
            <div>
              <Button
                variant="secondary"
                disabled
                className="bg-white/95 text-blue-900 opacity-90 cursor-not-allowed"
              >
                <Sparkles className="h-4 w-4" />
                Assistente Clínico com IA (em breve no Prompt 6)
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="h-5 w-5 text-blue-700" />
              Declaração de Comparecimento (PDF)
            </CardTitle>
            <CardDescription>
              Emissão imediata em papel timbrado azul e branco com seu nome e CRP
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!showDeclaracaoBox ? (
              <Button variant="outline" onClick={() => setShowDeclaracaoBox(true)}>
                <Printer className="h-4 w-4" />
                Emitir Declaração de Comparecimento
              </Button>
            ) : (
              <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="decl-data">Data</Label>
                    <Input
                      id="decl-data"
                      type="date"
                      value={declData}
                      onChange={(e) => setDeclData(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div>
                    <Label htmlFor="decl-inicio">Início</Label>
                    <Input
                      id="decl-inicio"
                      type="time"
                      value={declInicio}
                      onChange={(e) => setDeclInicio(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div>
                    <Label htmlFor="decl-fim">Término</Label>
                    <Input
                      id="decl-fim"
                      type="time"
                      value={declFim}
                      onChange={(e) => setDeclFim(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="decl-fin">Finalidade</Label>
                  <Input
                    id="decl-fin"
                    value={declFinalidade}
                    onChange={(e) => setDeclFinalidade(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowDeclaracaoBox(false)}
                  >
                    Cancelar
                  </Button>
                  <Button size="sm" onClick={handleEmitirDeclaracao}>
                    <Printer className="h-4 w-4" />
                    Abrir PDF para Impressão
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Histórico de Documentos Salvos */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <FileText className="h-5 w-5 text-blue-700" />
            Histórico de Documentos e Planos ({documentos.length})
          </CardTitle>
          <CardDescription>
            Todos os planos terapêuticos, atividades e relatórios salvos no prontuário deste paciente
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          {documentos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
              <FileText className="h-9 w-9 text-blue-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Nenhum documento ou plano terapêutico registrado ainda
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Planos gerados manualmente ou pelo Assistente Clínico com IA ficarão organizados aqui
                por ordem cronológica.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documentos.map((doc) => {
                const isExpanded = expandedId === doc.id
                return (
                  <div
                    key={doc.id}
                    className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : doc.id)}
                      className="flex w-full items-center justify-between gap-4 p-4 text-left hover:bg-blue-50/30 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900 truncate">
                            {doc.titulo}
                          </span>
                          <Badge tone="blue">{tipoLabels[doc.tipo] ?? doc.tipo}</Badge>
                          {doc.gerado_por_ia && (
                            <Badge tone="emerald">
                              <Sparkles className="h-3 w-3" />
                              IA
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Criado em {formatShortDatePtBr(doc.created_at)}
                        </p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/60 p-4">
                        <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-700">
                          {JSON.stringify(doc.conteudo, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
