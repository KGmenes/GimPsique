import { ExternalLink, X } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import {
  PoliticaPrivacidadeContent,
  TermosDeUsoContent,
} from '@/components/legal/LegalDocumentsContent'
import { SITE_CONFIG } from '@/config/siteConfig'

export type LegalDocKind = 'termos' | 'privacidade'

interface LegalDocumentModalProps {
  doc: LegalDocKind | null
  onClose: () => void
  onSwitchDoc?: (next: LegalDocKind) => void
}

export function LegalDocumentModal({ doc, onClose, onSwitchDoc }: LegalDocumentModalProps) {
  if (!doc) return null

  const isTermos = doc === 'termos'
  const publicPath = isTermos ? '/termos' : '/privacidade'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTermos ? 'Termos de Uso — GimPsique' : 'Política de Privacidade — GimPsique'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho com logo completa e alternador opcional */}
        <div className="shrink-0 border-b border-slate-100 bg-blue-950 px-5 py-4 sm:px-6 text-white space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <GimPsiqueLogo variant="light" size="sm" showSubtitle />
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold leading-snug">
                  {isTermos
                    ? 'Termos de Uso'
                    : 'Política de Privacidade e Sigilo (LGPD)'}
                </h3>
                <p className="text-[11px] text-blue-200">
                  Atualizado em {SITE_CONFIG.legalUpdatedAt} • Versão {SITE_CONFIG.termsVersion} •{' '}
                  {SITE_CONFIG.siteDomain}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg p-1.5 text-blue-100 hover:bg-white/15 cursor-pointer shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {onSwitchDoc && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onSwitchDoc('termos')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isTermos
                      ? 'bg-white text-blue-950'
                      : 'bg-white/10 text-blue-100 hover:bg-white/20'
                  }`}
                >
                  Termos de Uso
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchDoc('privacidade')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    !isTermos
                      ? 'bg-white text-blue-950'
                      : 'bg-white/10 text-blue-100 hover:bg-white/20'
                  }`}
                >
                  Política de Privacidade
                </button>
              </div>

              <a
                href={publicPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-200 hover:text-white underline underline-offset-2"
              >
                <span>Abrir página completa</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>

        {/* Corpo com rolagem fluida no celular e desktop */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {isTermos ? <TermosDeUsoContent compact /> : <PoliticaPrivacidadeContent compact />}
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-slate-50 px-5 py-3.5 sm:px-6 flex items-center justify-between gap-3">
          <a
            href={publicPath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900"
          >
            <span>{SITE_CONFIG.siteDomain}{publicPath}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  )
}
