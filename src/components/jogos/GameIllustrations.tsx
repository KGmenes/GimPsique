import type { JogoSlug } from '@/data/jogos/catalogo'
import type { CenaEmocaoId, EmocaoId } from '@/data/jogos/detetivesEmocoes'
import type { MemoriaSimboloId } from '@/data/jogos/memoriaMissao'
import type { EtapaRotinaIconId } from '@/data/jogos/minhaRotina'

/* ============================================================================
   Ilustrações SVG 100% próprias e amigáveis — Identidade GimPsique
   Cores calmas: #132E53, #2563EB, #EFF6FF, #FFFFFF + tons pastéis suaves
   ============================================================================ */

export function EmocaoFaceSvg({
  emocao,
  className = 'h-14 w-14',
}: {
  emocao: EmocaoId
  className?: string
}) {
  const palette: Record<EmocaoId, { face: string; cheek: string; stroke: string }> = {
    feliz: { face: '#FEF08A', cheek: '#FDA4AF', stroke: '#132E53' },
    triste: { face: '#BAE6FD', cheek: '#7DD3FC', stroke: '#132E53' },
    bravo: { face: '#FED7AA', cheek: '#FB923C', stroke: '#132E53' },
    com_medo: { face: '#E9D5FF', cheek: '#C4B5FD', stroke: '#132E53' },
    surpreso: { face: '#FBCFE8', cheek: '#F9A8D4', stroke: '#132E53' },
    calmo: { face: '#BBF7D0', cheek: '#86EFAC', stroke: '#132E53' },
    preocupado: { face: '#C7D2FE', cheek: '#A5B4FC', stroke: '#132E53' },
    com_vergonha: { face: '#FECDD3', cheek: '#FDA4AF', stroke: '#132E53' },
  }
  const c = palette[emocao]

  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <circle cx="40" cy="40" r="34" fill={c.face} stroke={c.stroke} strokeWidth="3.2" />
      {/* Bochechas suaves */}
      <circle cx="23" cy="46" r="5" fill={c.cheek} opacity={emocao === 'com_vergonha' ? 0.9 : 0.45} />
      <circle cx="57" cy="46" r="5" fill={c.cheek} opacity={emocao === 'com_vergonha' ? 0.9 : 0.45} />

      {/* Olhos e sobrancelhas */}
      {emocao === 'feliz' && (
        <>
          <circle cx="29" cy="34" r="3.6" fill={c.stroke} />
          <circle cx="51" cy="34" r="3.6" fill={c.stroke} />
          <path d="M26 48 Q40 60 54 48" fill="none" stroke={c.stroke} strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}

      {emocao === 'triste' && (
        <>
          <circle cx="29" cy="36" r="3.4" fill={c.stroke} />
          <circle cx="51" cy="36" r="3.4" fill={c.stroke} />
          <path d="M24 28 Q29 25 34 29" fill="none" stroke={c.stroke} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M56 28 Q51 25 46 29" fill="none" stroke={c.stroke} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M28 54 Q40 45 52 54" fill="none" stroke={c.stroke} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M56 41 Q59 46 56 50 Q53 46 56 41 Z" fill="#2563EB" opacity="0.85" />
        </>
      )}

      {emocao === 'bravo' && (
        <>
          <circle cx="29" cy="37" r="3.4" fill={c.stroke} />
          <circle cx="51" cy="37" r="3.4" fill={c.stroke} />
          <path d="M23 28 L35 32" fill="none" stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M57 28 L45 32" fill="none" stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M29 53 Q40 47 51 53" fill="none" stroke={c.stroke} strokeWidth="3.4" strokeLinecap="round" />
        </>
      )}

      {emocao === 'com_medo' && (
        <>
          <circle cx="29" cy="35" r="4.8" fill="#FFFFFF" stroke={c.stroke} strokeWidth="2.4" />
          <circle cx="51" cy="35" r="4.8" fill="#FFFFFF" stroke={c.stroke} strokeWidth="2.4" />
          <circle cx="29" cy="35" r="2.1" fill={c.stroke} />
          <circle cx="51" cy="35" r="2.1" fill={c.stroke} />
          <path d="M24 25 Q29 22 34 25" fill="none" stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M46 25 Q51 22 56 25" fill="none" stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M30 53 Q35 49 40 53 Q45 49 50 53" fill="none" stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" />
        </>
      )}

      {emocao === 'surpreso' && (
        <>
          <circle cx="29" cy="34" r="4" fill={c.stroke} />
          <circle cx="51" cy="34" r="4" fill={c.stroke} />
          <path d="M24 25 Q29 21 34 25" fill="none" stroke={c.stroke} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M46 25 Q51 21 56 25" fill="none" stroke={c.stroke} strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="40" cy="52" rx="6" ry="7.5" fill="#FFFFFF" stroke={c.stroke} strokeWidth="3" />
        </>
      )}

      {emocao === 'calmo' && (
        <>
          <path d="M24 36 Q29 31 34 36" fill="none" stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M46 36 Q51 31 56 36" fill="none" stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M30 50 Q40 56 50 50" fill="none" stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" />
        </>
      )}

      {emocao === 'preocupado' && (
        <>
          <circle cx="29" cy="36" r="3.4" fill={c.stroke} />
          <circle cx="51" cy="36" r="3.4" fill={c.stroke} />
          <path d="M23 30 Q29 26 35 28" fill="none" stroke={c.stroke} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M57 30 Q51 26 45 28" fill="none" stroke={c.stroke} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M30 51 Q35 49 40 51 Q45 53 50 50" fill="none" stroke={c.stroke} strokeWidth="3.2" strokeLinecap="round" />
        </>
      )}

      {emocao === 'com_vergonha' && (
        <>
          <path d="M25 35 Q29 38 33 35" fill="none" stroke={c.stroke} strokeWidth="3" strokeLinecap="round" />
          <path d="M47 35 Q51 38 55 35" fill="none" stroke={c.stroke} strokeWidth="3" strokeLinecap="round" />
          <path d="M33 51 Q40 54 47 51" fill="none" stroke={c.stroke} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

export function CenaEmocaoSvg({
  cena,
  className = 'h-40 w-full max-w-[280px]',
}: {
  cena: CenaEmocaoId
  className?: string
}) {
  return (
    <svg viewBox="0 0 260 150" className={className} aria-hidden="true">
      <rect x="4" y="4" width="252" height="142" rx="22" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2.5" />

      {/* Personagem amigável neutro à esquerda (sem revelar resposta óbvia demais, mantendo a cena legível) */}
      <g transform="translate(36, 36)">
        <circle cx="34" cy="30" r="22" fill="#FFE4C4" stroke="#132E53" strokeWidth="2.8" />
        <path d="M14 26 Q20 6 40 8 Q54 10 56 26 Q48 18 34 18 Q22 18 14 26 Z" fill="#132E53" />
        <circle cx="27" cy="31" r="2.6" fill="#132E53" />
        <circle cx="41" cy="31" r="2.6" fill="#132E53" />
        <path d="M29 41 Q34 43 39 41" fill="none" stroke="#132E53" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M14 82 Q16 56 34 56 Q52 56 54 82 Z" fill="#2563EB" stroke="#132E53" strokeWidth="2.6" />
      </g>

      {/* Elemento visual da situação à direita */}
      {cena === 'presente' && (
        <g transform="translate(140, 44)">
          <rect x="8" y="24" width="64" height="50" rx="10" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.8" />
          <rect x="34" y="24" width="12" height="50" fill="#2563EB" />
          <rect x="8" y="44" width="64" height="10" fill="#2563EB" />
          <path d="M40 24 C22 4 14 22 36 24" fill="#60A5FA" stroke="#132E53" strokeWidth="2.4" />
          <path d="M40 24 C58 4 66 22 44 24" fill="#60A5FA" stroke="#132E53" strokeWidth="2.4" />
          <circle cx="76" cy="14" r="4" fill="#FACC15" />
          <circle cx="4" cy="12" r="3" fill="#60A5FA" />
        </g>
      )}

      {cena === 'brinquedo_perdido' && (
        <g transform="translate(136, 36)">
          <rect x="8" y="18" width="76" height="66" rx="14" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2.5" strokeDasharray="6 5" />
          <text x="46" y="60" textAnchor="middle" fill="#2563EB" fontSize="34" fontWeight="700">?</text>
          <circle cx="76" cy="24" r="14" fill="#DBEAFE" stroke="#132E53" strokeWidth="2.4" />
          <line x1="86" y1="34" x2="96" y2="44" stroke="#132E53" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}

      {cena === 'esperando_janela' && (
        <g transform="translate(138, 28)">
          <rect x="6" y="8" width="76" height="82" rx="10" fill="#DBEAFE" stroke="#132E53" strokeWidth="2.8" />
          <line x1="44" y1="8" x2="44" y2="90" stroke="#132E53" strokeWidth="2.6" />
          <line x1="6" y1="49" x2="82" y2="49" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="64" cy="26" r="9" fill="#FEF08A" />
          <circle cx="24" cy="28" r="12" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.2" />
          <line x1="24" y1="28" x2="24" y2="21" stroke="#132E53" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="24" y1="28" x2="30" y2="30" stroke="#2563EB" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {cena === 'sorvete_caiu' && (
        <g transform="translate(138, 36)">
          <path d="M22 18 L42 54 L14 54 Z" fill="#FDE68A" stroke="#132E53" strokeWidth="2.5" transform="rotate(-18 28 36)" />
          <circle cx="56" cy="72" r="16" fill="#FBCFE8" stroke="#132E53" strokeWidth="2.5" />
          <ellipse cx="56" cy="86" rx="26" ry="7" fill="#F9A8D4" opacity="0.6" />
        </g>
      )}

      {cena === 'barulho_alto' && (
        <g transform="translate(132, 26)">
          <path d="M22 44 C10 44 10 26 24 26 C28 12 52 12 58 24 C74 24 76 44 62 44 Z" fill="#94A3B8" stroke="#132E53" strokeWidth="2.6" />
          <path d="M42 46 L32 68 L45 68 L37 92 L58 62 L44 62 L52 46 Z" fill="#FACC15" stroke="#132E53" strokeWidth="2.2" />
          <path d="M80 28 Q90 36 80 44" fill="none" stroke="#2563EB" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M88 22 Q102 36 88 50" fill="none" stroke="#2563EB" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {cena === 'torre_caiu' && (
        <g transform="translate(136, 40)">
          <rect x="8" y="54" width="24" height="22" rx="4" fill="#93C5FD" stroke="#132E53" strokeWidth="2.4" transform="rotate(-14 20 65)" />
          <rect x="38" y="58" width="24" height="22" rx="4" fill="#FDE68A" stroke="#132E53" strokeWidth="2.4" transform="rotate(18 50 69)" />
          <rect x="64" y="52" width="24" height="22" rx="4" fill="#A7F3D0" stroke="#132E53" strokeWidth="2.4" transform="rotate(32 76 63)" />
          <rect x="26" y="24" width="22" height="20" rx="4" fill="#FBCFE8" stroke="#132E53" strokeWidth="2.4" transform="rotate(-28 37 34)" />
        </g>
      )}

      {cena === 'festa_surpresa' && (
        <g transform="translate(136, 30)">
          <ellipse cx="22" cy="26" rx="12" ry="15" fill="#93C5FD" stroke="#132E53" strokeWidth="2.2" />
          <line x1="22" y1="41" x2="22" y2="62" stroke="#132E53" strokeWidth="1.8" />
          <ellipse cx="68" cy="24" rx="12" ry="15" fill="#FDE68A" stroke="#132E53" strokeWidth="2.2" />
          <line x1="68" y1="39" x2="68" y2="62" stroke="#132E53" strokeWidth="1.8" />
          <rect x="24" y="58" width="44" height="28" rx="6" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.6" />
          <rect x="24" y="58" width="44" height="10" rx="4" fill="#FBCFE8" stroke="#132E53" strokeWidth="2" />
          <rect x="43" y="44" width="6" height="14" fill="#2563EB" />
          <circle cx="46" cy="40" r="4" fill="#FACC15" />
        </g>
      )}

      {cena === 'chuva_parque' && (
        <g transform="translate(136, 26)">
          <path d="M22 40 C10 40 10 22 24 22 C28 10 52 10 58 22 C74 22 76 40 62 40 Z" fill="#BFDBFE" stroke="#132E53" strokeWidth="2.6" />
          <line x1="24" y1="50" x2="18" y2="68" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
          <line x1="42" y1="50" x2="36" y2="72" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
          <line x1="60" y1="50" x2="54" y2="68" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
          <path d="M18 92 L72 92" stroke="#86EFAC" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}

      {cena === 'escola_nova' && (
        <g transform="translate(134, 30)">
          <polygon points="46,10 8,36 84,36" fill="#93C5FD" stroke="#132E53" strokeWidth="2.6" />
          <rect x="14" y="36" width="64" height="52" rx="4" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.6" />
          <rect x="37" y="56" width="18" height="32" rx="4" fill="#2563EB" />
          <rect x="20" y="46" width="12" height="12" rx="2" fill="#DBEAFE" stroke="#132E53" strokeWidth="1.8" />
          <rect x="60" y="46" width="12" height="12" rx="2" fill="#DBEAFE" stroke="#132E53" strokeWidth="1.8" />
        </g>
      )}

      {cena === 'desenho_elogiado' && (
        <g transform="translate(138, 30)">
          <rect x="10" y="12" width="68" height="74" rx="8" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="28" cy="30" r="8" fill="#FEF08A" />
          <path d="M18 72 L36 48 L50 64 L60 52 L70 72 Z" fill="#86EFAC" />
          <polygon points="74,8 77,15 84,15 78,19 80,26 74,22 68,26 70,19 64,15 71,15" fill="#FACC15" stroke="#132E53" strokeWidth="1.6" />
        </g>
      )}

      {cena === 'livro_sozinho' && (
        <g transform="translate(134, 36)">
          <ellipse cx="46" cy="70" rx="40" ry="14" fill="#BBF7D0" stroke="#132E53" strokeWidth="2.4" />
          <path d="M18 30 Q34 24 46 34 L46 66 Q34 58 18 64 Z" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.4" />
          <path d="M74 30 Q58 24 46 34 L46 66 Q58 58 74 64 Z" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.4" />
          <circle cx="46" cy="14" r="4" fill="#60A5FA" />
        </g>
      )}

      {cena === 'amigo_sem_vez' && (
        <g transform="translate(136, 26)">
          <line x1="16" y1="14" x2="76" y2="14" stroke="#132E53" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="28" y1="14" x2="28" y2="66" stroke="#132E53" strokeWidth="2.4" />
          <line x1="64" y1="14" x2="64" y2="66" stroke="#132E53" strokeWidth="2.4" />
          <rect x="20" y="66" width="52" height="10" rx="5" fill="#FDBA74" stroke="#132E53" strokeWidth="2.4" />
          <path d="M12 88 L80 88" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 6" />
        </g>
      )}
    </svg>
  )
}

export function RotinaIconSvg({
  icone,
  className = 'h-14 w-14',
}: {
  icone: EtapaRotinaIconId
  className?: string
}) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <rect x="4" y="4" width="72" height="72" rx="18" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="2.4" />

      {icone === 'acordar' && (
        <g>
          <circle cx="40" cy="34" r="14" fill="#FEF08A" stroke="#132E53" strokeWidth="2.6" />
          <line x1="40" y1="12" x2="40" y2="17" stroke="#132E53" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="19" y1="34" x2="24" y2="34" stroke="#132E53" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="56" y1="34" x2="61" y2="34" stroke="#132E53" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="25" y1="19" x2="29" y2="23" stroke="#132E53" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="55" y1="19" x2="51" y2="23" stroke="#132E53" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M14 58 Q40 48 66 58" fill="none" stroke="#2563EB" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}

      {icone === 'escovar_dentes' && (
        <g>
          <rect x="16" y="44" width="48" height="10" rx="5" fill="#2563EB" stroke="#132E53" strokeWidth="2.4" />
          <rect x="48" y="32" width="16" height="12" rx="3" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.2" />
          <path d="M48 32 Q54 22 64 28" fill="#BAE6FD" stroke="#2563EB" strokeWidth="2" />
          <circle cx="28" cy="26" r="5" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2" />
          <circle cx="38" cy="20" r="3.5" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2" />
        </g>
      )}

      {icone === 'tomar_cafe' && (
        <g>
          <rect x="18" y="34" width="32" height="26" rx="8" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.6" />
          <path d="M50 40 C60 40 60 54 50 54" fill="none" stroke="#132E53" strokeWidth="2.6" />
          <rect x="14" y="60" width="44" height="5" rx="2.5" fill="#93C5FD" />
          <path d="M28 26 Q31 20 28 16" fill="none" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M38 26 Q41 20 38 16" fill="none" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {icone === 'vestir_roupa' && (
        <g>
          <path d="M26 20 L40 26 L54 20 L64 30 L56 40 L52 36 L52 60 L28 60 L28 36 L24 40 L16 30 Z" fill="#93C5FD" stroke="#132E53" strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="40" cy="42" r="5" fill="#FEF08A" />
        </g>
      )}

      {icone === 'pegar_mochila' && (
        <g>
          <path d="M30 24 C30 15 50 15 50 24" fill="none" stroke="#132E53" strokeWidth="3" strokeLinecap="round" />
          <rect x="20" y="24" width="40" height="40" rx="12" fill="#2563EB" stroke="#132E53" strokeWidth="2.6" />
          <rect x="27" y="42" width="26" height="15" rx="5" fill="#DBEAFE" stroke="#132E53" strokeWidth="2.2" />
          <line x1="34" y1="48" x2="46" y2="48" stroke="#132E53" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {icone === 'guardar_brinquedos' && (
        <g>
          <rect x="18" y="38" width="44" height="26" rx="7" fill="#FDE68A" stroke="#132E53" strokeWidth="2.6" />
          <rect x="24" y="22" width="14" height="16" rx="3" fill="#93C5FD" stroke="#132E53" strokeWidth="2.2" />
          <circle cx="50" cy="30" r="8" fill="#FBCFE8" stroke="#132E53" strokeWidth="2.2" />
        </g>
      )}

      {icone === 'tomar_banho' && (
        <g>
          <path d="M22 22 L44 22 L52 30" fill="none" stroke="#132E53" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="52" cy="33" rx="10" ry="5" fill="#BFDBFE" stroke="#132E53" strokeWidth="2.4" />
          <line x1="46" y1="44" x2="43" y2="56" stroke="#2563EB" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="53" y1="45" x2="52" y2="59" stroke="#2563EB" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="60" y1="44" x2="62" y2="56" stroke="#2563EB" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}

      {icone === 'colocar_pijama' && (
        <g>
          <path d="M26 20 L40 26 L54 20 L62 30 L54 38 L52 35 L52 60 L28 60 L28 35 L26 38 L18 30 Z" fill="#C7D2FE" stroke="#132E53" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="36" cy="38" r="2.5" fill="#FEF08A" />
          <circle cx="46" cy="48" r="2.5" fill="#FEF08A" />
          <circle cx="35" cy="52" r="2" fill="#FFFFFF" />
        </g>
      )}

      {icone === 'deitar_dormir' && (
        <g>
          <rect x="14" y="42" width="52" height="18" rx="6" fill="#93C5FD" stroke="#132E53" strokeWidth="2.6" />
          <rect x="16" y="34" width="18" height="10" rx="5" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.2" />
          <path d="M54 16 C48 18 48 28 56 30 C50 32 42 26 44 19 C45 15 50 14 54 16 Z" fill="#FEF08A" stroke="#132E53" strokeWidth="2" />
        </g>
      )}

      {icone === 'escolher_caderno' && (
        <g>
          <rect x="22" y="16" width="38" height="48" rx="6" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.6" />
          <rect x="22" y="16" width="10" height="48" rx="4" fill="#2563EB" />
          <line x1="38" y1="30" x2="53" y2="30" stroke="#93C5FD" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="38" y1="40" x2="53" y2="40" stroke="#93C5FD" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="38" y1="50" x2="48" y2="50" stroke="#93C5FD" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {icone === 'guardar_estojo' && (
        <g>
          <rect x="14" y="34" width="52" height="24" rx="10" fill="#BBF7D0" stroke="#132E53" strokeWidth="2.6" />
          <line x1="20" y1="44" x2="60" y2="44" stroke="#132E53" strokeWidth="2.4" strokeDasharray="4 4" />
          <rect x="28" y="20" width="28" height="8" rx="3" fill="#FEF08A" stroke="#132E53" strokeWidth="2" transform="rotate(-12 42 24)" />
        </g>
      )}

      {icone === 'colocar_lanche' && (
        <g>
          <circle cx="40" cy="46" r="16" fill="#FCA5A5" stroke="#132E53" strokeWidth="2.6" />
          <path d="M40 30 Q42 22 48 20" fill="none" stroke="#132E53" strokeWidth="2.6" strokeLinecap="round" />
          <ellipse cx="48" cy="25" rx="7" ry="4" fill="#86EFAC" stroke="#132E53" strokeWidth="2" />
        </g>
      )}

      {icone === 'fechar_mochila' && (
        <g>
          <rect x="20" y="22" width="40" height="42" rx="12" fill="#2563EB" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="56" cy="24" r="11" fill="#86EFAC" stroke="#132E53" strokeWidth="2.2" />
          <path d="M51 24 L55 28 L61 20" fill="none" stroke="#132E53" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="28" y="42" width="24" height="14" rx="5" fill="#DBEAFE" stroke="#132E53" strokeWidth="2.2" />
        </g>
      )}
    </svg>
  )
}

export function MemoriaSimboloSvg({
  simbolo,
  className = 'h-14 w-14',
}: {
  simbolo: MemoriaSimboloId
  className?: string
}) {
  if (simbolo === 'carinha_feliz') return <EmocaoFaceSvg emocao="feliz" className={className} />
  if (simbolo === 'carinha_calma') return <EmocaoFaceSvg emocao="calmo" className={className} />

  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      {simbolo === 'sol' && (
        <g>
          <circle cx="40" cy="40" r="16" fill="#FDE047" stroke="#132E53" strokeWidth="3" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="40"
              y1="12"
              x2="40"
              y2="19"
              stroke="#132E53"
              strokeWidth="3.2"
              strokeLinecap="round"
              transform={`rotate(${deg} 40 40)`}
            />
          ))}
        </g>
      )}

      {simbolo === 'estrela' && (
        <polygon
          points="40,11 48,29 68,31 53,44 57,64 40,54 23,64 27,44 12,31 32,29"
          fill="#FDE047"
          stroke="#132E53"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      )}

      {simbolo === 'nuvem' && (
        <path
          d="M22 54 C12 54 12 38 24 38 C26 24 46 22 52 34 C66 34 68 54 54 54 Z"
          fill="#BAE6FD"
          stroke="#132E53"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      )}

      {simbolo === 'coracao' && (
        <path
          d="M40 64 C20 50 14 38 14 29 C14 20 21 14 29 14 C35 14 38 18 40 22 C42 18 45 14 51 14 C59 14 66 20 66 29 C66 38 60 50 40 64 Z"
          fill="#F9A8D4"
          stroke="#132E53"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      )}

      {simbolo === 'borboleta' && (
        <g>
          <ellipse cx="26" cy="34" rx="14" ry="12" fill="#C4B5FD" stroke="#132E53" strokeWidth="2.8" />
          <ellipse cx="54" cy="34" rx="14" ry="12" fill="#C4B5FD" stroke="#132E53" strokeWidth="2.8" />
          <ellipse cx="28" cy="50" rx="10" ry="9" fill="#93C5FD" stroke="#132E53" strokeWidth="2.8" />
          <ellipse cx="52" cy="50" rx="10" ry="9" fill="#93C5FD" stroke="#132E53" strokeWidth="2.8" />
          <rect x="37" y="24" width="6" height="34" rx="3" fill="#132E53" />
          <path d="M39 24 Q33 14 28 16" fill="none" stroke="#132E53" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M41 24 Q47 14 52 16" fill="none" stroke="#132E53" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {simbolo === 'casa' && (
        <g>
          <polygon points="40,14 14,38 66,38" fill="#93C5FD" stroke="#132E53" strokeWidth="3" strokeLinejoin="round" />
          <rect x="20" y="38" width="40" height="28" rx="4" fill="#FFFFFF" stroke="#132E53" strokeWidth="3" />
          <rect x="34" y="48" width="12" height="18" rx="3" fill="#2563EB" />
        </g>
      )}

      {simbolo === 'livro' && (
        <g>
          <path d="M14 24 Q28 20 40 28 L40 60 Q28 54 14 58 Z" fill="#99F6E4" stroke="#132E53" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M66 24 Q52 20 40 28 L40 60 Q52 54 66 58 Z" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.8" strokeLinejoin="round" />
        </g>
      )}

      {simbolo === 'flor' && (
        <g>
          <circle cx="40" cy="22" r="10" fill="#FDA4AF" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="56" cy="36" r="10" fill="#FDA4AF" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="50" cy="54" r="10" fill="#FDA4AF" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="30" cy="54" r="10" fill="#FDA4AF" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="24" cy="36" r="10" fill="#FDA4AF" stroke="#132E53" strokeWidth="2.6" />
          <circle cx="40" cy="40" r="10" fill="#FEF08A" stroke="#132E53" strokeWidth="2.6" />
        </g>
      )}
    </svg>
  )
}

export function JogoCapaSvg({
  slug,
  className = 'h-28 w-full',
}: {
  slug: JogoSlug
  className?: string
}) {
  if (slug === 'detetives-das-emocoes') {
    return (
      <svg viewBox="0 0 240 120" className={className} aria-hidden="true">
        <rect x="2" y="2" width="236" height="116" rx="20" fill="#EFF6FF" />
        <circle cx="62" cy="60" r="28" fill="#FEF08A" stroke="#132E53" strokeWidth="3" />
        <circle cx="53" cy="54" r="3" fill="#132E53" />
        <circle cx="71" cy="54" r="3" fill="#132E53" />
        <path d="M51 66 Q62 76 73 66" fill="none" stroke="#132E53" strokeWidth="3" strokeLinecap="round" />

        <circle cx="122" cy="64" r="24" fill="#BAE6FD" stroke="#132E53" strokeWidth="3" />
        <circle cx="115" cy="60" r="2.6" fill="#132E53" />
        <circle cx="129" cy="60" r="2.6" fill="#132E53" />
        <path d="M114 72 Q122 66 130 72" fill="none" stroke="#132E53" strokeWidth="2.8" strokeLinecap="round" />

        <circle cx="176" cy="56" r="22" fill="#FFFFFF" stroke="#2563EB" strokeWidth="4" />
        <line x1="191" y1="71" x2="206" y2="86" stroke="#132E53" strokeWidth="6" strokeLinecap="round" />
        <path d="M168 56 Q176 48 184 56" fill="none" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
      </svg>
    )
  }

  if (slug === 'minha-rotina-meu-caminho') {
    return (
      <svg viewBox="0 0 240 120" className={className} aria-hidden="true">
        <rect x="2" y="2" width="236" height="116" rx="20" fill="#EFF6FF" />
        <path d="M36 62 L204 62" stroke="#93C5FD" strokeWidth="5" strokeLinecap="round" strokeDasharray="8 8" />
        {/* Etapa 1 */}
        <rect x="26" y="34" width="48" height="52" rx="14" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.8" />
        <circle cx="50" cy="56" r="11" fill="#FEF08A" stroke="#132E53" strokeWidth="2.4" />
        <circle cx="50" cy="86" r="10" fill="#2563EB" />
        <text x="50" y="90" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">1</text>

        {/* Etapa 2 */}
        <rect x="96" y="34" width="48" height="52" rx="14" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.8" />
        <rect x="108" y="48" width="24" height="18" rx="6" fill="#BBF7D0" stroke="#132E53" strokeWidth="2.4" />
        <circle cx="120" cy="86" r="10" fill="#2563EB" />
        <text x="120" y="90" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">2</text>

        {/* Etapa 3 */}
        <rect x="166" y="34" width="48" height="52" rx="14" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.8" />
        <rect x="178" y="46" width="24" height="24" rx="7" fill="#2563EB" stroke="#132E53" strokeWidth="2.2" />
        <circle cx="190" cy="86" r="10" fill="#2563EB" />
        <text x="190" y="90" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">3</text>
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 240 120" className={className} aria-hidden="true">
      <rect x="2" y="2" width="236" height="116" rx="20" fill="#EFF6FF" />
      {/* Carta virada */}
      <rect x="34" y="24" width="46" height="68" rx="12" fill="#2563EB" stroke="#132E53" strokeWidth="2.8" />
      <circle cx="57" cy="58" r="10" fill="#93C5FD" />

      {/* Par encontrado 1 */}
      <rect x="96" y="20" width="48" height="72" rx="12" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.8" />
      <polygon points="120,38 124,48 135,49 127,56 129,67 120,61 111,67 113,56 105,49 116,48" fill="#FDE047" stroke="#132E53" strokeWidth="2.2" />

      {/* Par encontrado 2 */}
      <rect x="158" y="20" width="48" height="72" rx="12" fill="#FFFFFF" stroke="#132E53" strokeWidth="2.8" />
      <polygon points="182,38 186,48 197,49 189,56 191,67 182,61 173,67 175,56 167,49 178,48" fill="#FDE047" stroke="#132E53" strokeWidth="2.2" />
    </svg>
  )
}
