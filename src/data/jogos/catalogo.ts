export type JogoSlug =
  | 'detetives-das-emocoes'
  | 'minha-rotina-meu-caminho'
  | 'memoria-em-missao'

export type JogoDificuldade = 'facil' | 'normal'

export interface JogoCatalogoItem {
  slug: JogoSlug
  nome: string
  descricaoCurta: string
  subtituloCrianca: string
  dificuldadePadrao: JogoDificuldade
  descricaoFacil: string
  descricaoNormal: string
}

export const JOGOS_CATALOGO: JogoCatalogoItem[] = [
  {
    slug: 'detetives-das-emocoes',
    nome: 'Detetives das Emoções',
    descricaoCurta: 'Exercita reconhecer emoções em histórias curtas do dia a dia.',
    subtituloCrianca: 'Vamos ler histórias curtinhas e descobrir como cada personagem pode se sentir.',
    dificuldadePadrao: 'facil',
    descricaoFacil: 'Começa com 2 opções e situações bem claras.',
    descricaoNormal: 'Traz 3 a 4 opções e pistas mais sutis.',
  },
  {
    slug: 'minha-rotina-meu-caminho',
    nome: 'Minha Rotina, Meu Caminho',
    descricaoCurta: 'Exercita organizar passos simples da manhã, da mochila e da hora de dormir.',
    subtituloCrianca: 'Vamos colocar em ordem cada passo do dia, do seu jeitinho e com calma.',
    dificuldadePadrao: 'facil',
    descricaoFacil: 'Começa com 2 ou 3 etapas e avança devagar.',
    descricaoNormal: 'Sequências completas com 4 ou 5 etapas.',
  },
  {
    slug: 'memoria-em-missao',
    nome: 'Memória em Missão',
    descricaoCurta: 'Exercita atenção e memória visual encontrando pares de carinhas e objetos.',
    subtituloCrianca: 'Vire duas cartas por vez para encontrar os pares iguais, sem pressa.',
    dificuldadePadrao: 'facil',
    descricaoFacil: 'Começa com 4 cartas (2 pares) e avança até 8 cartas.',
    descricaoNormal: 'Começa com 6 cartas (3 pares) e avança até 10 cartas.',
  },
]

export function isValidJogoSlug(raw: string | undefined): raw is JogoSlug {
  return JOGOS_CATALOGO.some((j) => j.slug === raw)
}

export function getJogoBySlug(slug: string | undefined): JogoCatalogoItem | null {
  if (!slug) return null
  return JOGOS_CATALOGO.find((j) => j.slug === slug) ?? null
}

export function normalizeDificuldade(raw: string | null | undefined): JogoDificuldade {
  return raw === 'normal' ? 'normal' : 'facil'
}
