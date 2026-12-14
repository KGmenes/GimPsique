export type MemoriaSimboloId =
  | 'sol'
  | 'estrela'
  | 'nuvem'
  | 'coracao'
  | 'livro'
  | 'casa'
  | 'borboleta'
  | 'flor'
  | 'carinha_feliz'
  | 'carinha_calma'

export interface MemoriaCartaModelo {
  id: MemoriaSimboloId
  nome: string
  corFundo: string
  corBorda: string
}

export const MEMORIA_SIMBOLOS: MemoriaCartaModelo[] = [
  { id: 'carinha_feliz', nome: 'Carinha feliz', corFundo: '#FEF9C3', corBorda: '#FACC15' },
  { id: 'sol', nome: 'Sol', corFundo: '#FFEDD5', corBorda: '#FDBA74' },
  { id: 'nuvem', nome: 'Nuvem', corFundo: '#E0F2FE', corBorda: '#7DD3FC' },
  { id: 'coracao', nome: 'Coração', corFundo: '#FCE7F3', corBorda: '#F9A8D4' },
  { id: 'carinha_calma', nome: 'Carinha calma', corFundo: '#DCFCE7', corBorda: '#86EFAC' },
  { id: 'estrela', nome: 'Estrela', corFundo: '#FEF3C7', corBorda: '#FCD34D' },
  { id: 'borboleta', nome: 'Borboleta', corFundo: '#F3E8FF', corBorda: '#C4B5FD' },
  { id: 'casa', nome: 'Casinha', corFundo: '#E0E7FF', corBorda: '#A5B4FC' },
  { id: 'livro', nome: 'Livro', corFundo: '#CCFBF1', corBorda: '#5EEAD4' },
  { id: 'flor', nome: 'Flor', corFundo: '#FFE4E6', corBorda: '#FDA4AF' },
]

export interface FaseMemoria {
  id: string
  titulo: string
  subtitulo: string
  pares: number
}

export const FASES_MEMORIA_FACIL: FaseMemoria[] = [
  {
    id: 'facil_4',
    titulo: 'Fase 1 — 4 cartas',
    subtitulo: 'Encontre os 2 pares iguais, sem pressa.',
    pares: 2,
  },
  {
    id: 'facil_6',
    titulo: 'Fase 2 — 6 cartas',
    subtitulo: 'Agora são 3 pares! Olhe com calma.',
    pares: 3,
  },
  {
    id: 'facil_8',
    titulo: 'Fase 3 — 8 cartas',
    subtitulo: 'Última missão: 4 pares para descobrir.',
    pares: 4,
  },
]

export const FASES_MEMORIA_NORMAL: FaseMemoria[] = [
  {
    id: 'normal_6',
    titulo: 'Fase 1 — 6 cartas',
    subtitulo: 'Encontre os 3 pares iguais, no seu tempo.',
    pares: 3,
  },
  {
    id: 'normal_8',
    titulo: 'Fase 2 — 8 cartas',
    subtitulo: 'Agora são 4 pares! Respire e observe.',
    pares: 4,
  },
  {
    id: 'normal_10',
    titulo: 'Fase 3 — 10 cartas',
    subtitulo: 'Última missão: 5 pares para descobrir.',
    pares: 5,
  },
]
