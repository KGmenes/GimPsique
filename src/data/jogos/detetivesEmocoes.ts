export type EmocaoId =
  | 'feliz'
  | 'triste'
  | 'bravo'
  | 'com_medo'
  | 'surpreso'
  | 'calmo'
  | 'preocupado'
  | 'com_vergonha'

export interface EmocaoMeta {
  id: EmocaoId
  nome: string
  corFundo: string
  corBorda: string
}

export const EMOCOES_CATALOGO: Record<EmocaoId, EmocaoMeta> = {
  feliz: {
    id: 'feliz',
    nome: 'Feliz',
    corFundo: '#FEF9C3',
    corBorda: '#FACC15',
  },
  triste: {
    id: 'triste',
    nome: 'Triste',
    corFundo: '#E0F2FE',
    corBorda: '#7DD3FC',
  },
  bravo: {
    id: 'bravo',
    nome: 'Bravo',
    corFundo: '#FFEDD5',
    corBorda: '#FDBA74',
  },
  com_medo: {
    id: 'com_medo',
    nome: 'Com medo',
    corFundo: '#F3E8FF',
    corBorda: '#C4B5FD',
  },
  surpreso: {
    id: 'surpreso',
    nome: 'Surpreso',
    corFundo: '#FCE7F3',
    corBorda: '#F9A8D4',
  },
  calmo: {
    id: 'calmo',
    nome: 'Calmo',
    corFundo: '#DCFCE7',
    corBorda: '#86EFAC',
  },
  preocupado: {
    id: 'preocupado',
    nome: 'Preocupado',
    corFundo: '#E0E7FF',
    corBorda: '#A5B4FC',
  },
  com_vergonha: {
    id: 'com_vergonha',
    nome: 'Com vergonha',
    corFundo: '#FFE4E6',
    corBorda: '#FDA4AF',
  },
}

export type CenaEmocaoId =
  | 'presente'
  | 'brinquedo_perdido'
  | 'esperando_janela'
  | 'sorvete_caiu'
  | 'barulho_alto'
  | 'torre_caiu'
  | 'festa_surpresa'
  | 'chuva_parque'
  | 'escola_nova'
  | 'desenho_elogiado'
  | 'livro_sozinho'
  | 'amigo_sem_vez'

export interface SituacaoEmocao {
  id: string
  cena: CenaEmocaoId
  titulo: string
  historia: string
  pergunta: string
  /** Alternativas no modo fácil (2 a 3 opções) */
  opcoesFacil: EmocaoId[]
  /** Alternativas no modo normal (3 a 4 opções) */
  opcoesNormal: EmocaoId[]
  /** Emoções razoáveis aceitas para esta situação (pode haver mais de uma!) */
  emocoesAceitas: EmocaoId[]
  /** Explicação gentil específica para cada emoção aceita */
  feedbackPorEmocao: Partial<Record<EmocaoId, string>>
  /** Dica acolhedora quando a criança escolhe outra opção — nunca pune nem diz "errado" */
  dicaGentil: string
}

export const SITUACOES_DETETIVES: SituacaoEmocao[] = [
  {
    id: 'presente',
    cena: 'presente',
    titulo: 'Uma caixa com laço',
    historia: 'Léo ganhou um presente embrulhado com papel colorido que ele queria muito.',
    pergunta: 'Como Léo pode estar se sentindo?',
    opcoesFacil: ['feliz', 'triste'],
    opcoesNormal: ['feliz', 'surpreso', 'triste', 'bravo'],
    emocoesAceitas: ['feliz', 'surpreso'],
    feedbackPorEmocao: {
      feliz: 'Isso mesmo! Ganhar algo esperado costuma deixar a gente bem feliz.',
      surpreso: 'Faz muito sentido! Quando o presente chega de repente, a gente pode ficar surpreso e feliz ao mesmo tempo.',
    },
    dicaGentil: 'Olha o laço colorido do presente que Léo queria muito. Quando recebemos algo legal, qual carinha combina mais?',
  },
  {
    id: 'brinquedo_perdido',
    cena: 'brinquedo_perdido',
    titulo: 'Cadê o ursinho?',
    historia: 'Bia procurou seu brinquedo favorito no quarto inteiro e não encontrou em lugar nenhum.',
    pergunta: 'Como Bia pode estar se sentindo?',
    opcoesFacil: ['triste', 'feliz'],
    opcoesNormal: ['triste', 'preocupado', 'feliz', 'calmo'],
    emocoesAceitas: ['triste', 'preocupado'],
    feedbackPorEmocao: {
      triste: 'Você percebeu bem! Perder um brinquedo querido pode deixar a gente triste.',
      preocupado: 'Ótima leitura! Quando não achamos algo importante, também podemos ficar preocupados pensando onde ele está.',
    },
    dicaGentil: 'Pense em como é procurar algo de que você gosta muito e não achar. Qual carinha mostra esse sentimento?',
  },
  {
    id: 'esperando_janela',
    cena: 'esperando_janela',
    titulo: 'Olhando pela janela',
    historia: 'Duda está perto da janela esperando alguém muito querido chegar faz um tempão.',
    pergunta: 'Como Duda pode estar se sentindo enquanto espera?',
    opcoesFacil: ['preocupado', 'feliz'],
    opcoesNormal: ['preocupado', 'triste', 'feliz', 'bravo'],
    emocoesAceitas: ['preocupado', 'triste'],
    feedbackPorEmocao: {
      preocupado: 'Faz sentido! Esperar muito tempo pode deixar a gente preocupado, querendo saber se a pessoa já está chegando.',
      triste: 'Também pode acontecer! Quando a espera demora, bate saudade e um pouco de tristeza.',
    },
    dicaGentil: 'Esperar alguém por bastante tempo pode dar um friozinho na barriga ou saudade. Vamos olhar as carinhas de novo?',
  },
  {
    id: 'sorvete_caiu',
    cena: 'sorvete_caiu',
    titulo: 'Opa, o sorvete!',
    historia: 'Na primeira lambida, a bola de sorvete de Caio escorregou da casquinha e caiu no chão.',
    pergunta: 'Como Caio pode estar se sentindo?',
    opcoesFacil: ['triste', 'calmo'],
    opcoesNormal: ['triste', 'bravo', 'surpreso', 'calmo'],
    emocoesAceitas: ['triste', 'bravo', 'surpreso'],
    feedbackPorEmocao: {
      triste: 'Verdade! Perder o sorvete logo no começo costuma dar tristeza.',
      bravo: 'Também acontece! Quando algo dá errado de repente, podemos ficar bravos ou chateados.',
      surpreso: 'Sim! Foi tão rápido que dá até um sustinho de surpresa na hora.',
    },
    dicaGentil: 'O sorvete acabou de cair no chão antes de Caio conseguir comer. Como você acha que ele se sentiu nesse momento?',
  },
  {
    id: 'barulho_alto',
    cena: 'barulho_alto',
    titulo: 'Um trovão bem forte',
    historia: 'A chuva começou e um trovão bem alto fez barulho perto da janela do quarto.',
    pergunta: 'Como a criança pode se sentir com esse barulho alto?',
    opcoesFacil: ['com_medo', 'feliz'],
    opcoesNormal: ['com_medo', 'surpreso', 'preocupado', 'feliz'],
    emocoesAceitas: ['com_medo', 'surpreso', 'preocupado'],
    feedbackPorEmocao: {
      com_medo: 'Faz todo sentido! Barulhos altos e inesperados podem dar medo, e tudo bem procurar um lugar confortável.',
      surpreso: 'Isso mesmo! Um som forte de repente pode assustar e deixar a gente surpreso.',
      preocupado: 'Boa percepção! O barulho forte também pode deixar a gente preocupado com a tempestade.',
    },
    dicaGentil: 'Barulhos muito altos de repente costumam incomodar ou assustar. Qual carinha combina mais com isso?',
  },
  {
    id: 'torre_caiu',
    cena: 'torre_caiu',
    titulo: 'A torre de blocos',
    historia: 'Nina passou vários minutos montando uma torre bem alta, e ela desabou toda no último bloco.',
    pergunta: 'Como Nina pode estar se sentindo agora?',
    opcoesFacil: ['bravo', 'feliz'],
    opcoesNormal: ['bravo', 'triste', 'feliz', 'calmo'],
    emocoesAceitas: ['bravo', 'triste'],
    feedbackPorEmocao: {
      bravo: 'Faz muito sentido! Quando a gente se esforça e a torre cai, pode dar vontade de ficar bravo.',
      triste: 'Também é muito comum! Ver o trabalho cair pode deixar a gente triste e desanimado.',
    },
    dicaGentil: 'Nina se dedicou bastante para montar a torre e ela caiu bem no final. Qual sentimento costuma aparecer nessa hora?',
  },
  {
    id: 'festa_surpresa',
    cena: 'festa_surpresa',
    titulo: 'Luzes acesas!',
    historia: 'Quando Rafa abriu a porta da sala, todos os amigos estavam lá com um bolo e balões.',
    pergunta: 'Como Rafa pode se sentir ao abrir a porta?',
    opcoesFacil: ['surpreso', 'triste'],
    opcoesNormal: ['surpreso', 'feliz', 'com_vergonha', 'triste'],
    emocoesAceitas: ['surpreso', 'feliz', 'com_vergonha'],
    feedbackPorEmocao: {
      surpreso: 'Isso! Ver todo mundo esperando sem saber antes dá uma grande surpresa.',
      feliz: 'Sim! Encontrar amigos e um bolo pode deixar a pessoa bem feliz.',
      com_vergonha: 'Ótima leitura! Algumas pessoas ficam um pouco com vergonha quando todo mundo olha para elas de repente.',
    },
    dicaGentil: 'Rafa não sabia que havia amigos e balões esperando atrás da porta. Que carinha mostra essa reação?',
  },
  {
    id: 'chuva_parque',
    cena: 'chuva_parque',
    titulo: 'Chuva na hora do parque',
    historia: 'Estava tudo combinado para ir ao parque, mas começou a chover forte e o passeio precisou mudar.',
    pergunta: 'Como a criança pode se sentir quando o plano muda de repente?',
    opcoesFacil: ['triste', 'bravo', 'feliz'],
    opcoesNormal: ['triste', 'bravo', 'preocupado', 'feliz'],
    emocoesAceitas: ['triste', 'bravo', 'preocupado'],
    feedbackPorEmocao: {
      triste: 'Verdade! Mudar um passeio esperado pode deixar a gente bem triste.',
      bravo: 'Faz sentido! Mudanças de plano de última hora podem deixar a gente bravo ou frustrado.',
      preocupado: 'Boa observação! Quando o combinado muda de repente, também podemos ficar preocupados sem saber o que vai acontecer depois.',
    },
    dicaGentil: 'Quando um passeio esperado não pode acontecer por causa da chuva, geralmente não é uma sensação de alegria. Vamos tentar outra carinha?',
  },
  {
    id: 'escola_nova',
    cena: 'escola_nova',
    titulo: 'Primeiro dia na sala nova',
    historia: 'Hoje é o primeiro dia de Theo em uma escola nova, onde ele ainda não conhece ninguém.',
    pergunta: 'Como Theo pode estar se sentindo na entrada?',
    opcoesFacil: ['com_vergonha', 'preocupado', 'bravo'],
    opcoesNormal: ['com_vergonha', 'preocupado', 'com_medo', 'bravo'],
    emocoesAceitas: ['com_vergonha', 'preocupado', 'com_medo'],
    feedbackPorEmocao: {
      com_vergonha: 'Faz muito sentido! Chegar num lugar cheio de pessoas novas pode dar vergonha ou timidez.',
      preocupado: 'Sim! Pensar em como vai ser o dia num lugar novo costuma deixar a gente preocupado.',
      com_medo: 'Também acontece muito! Coisas novas e desconhecidas podem dar um pouco de medo no começo.',
    },
    dicaGentil: 'Entrar num lugar novo sem conhecer ninguém costuma dar um friozinho na barriga. Qual carinha combina mais?',
  },
  {
    id: 'desenho_elogiado',
    cena: 'desenho_elogiado',
    titulo: 'O desenho na parede',
    historia: 'A professora olhou o desenho de Mel com carinho e disse que gostou muito das cores.',
    pergunta: 'Como Mel pode se sentir ouvindo isso?',
    opcoesFacil: ['feliz', 'com_vergonha', 'bravo'],
    opcoesNormal: ['feliz', 'com_vergonha', 'calmo', 'bravo'],
    emocoesAceitas: ['feliz', 'com_vergonha'],
    feedbackPorEmocao: {
      feliz: 'Isso mesmo! Receber um elogio por algo feito com carinho costuma deixar a gente feliz.',
      com_vergonha: 'Muito bem observado! Tem gente que fica feliz e também um pouquinho com vergonha quando recebe elogio.',
    },
    dicaGentil: 'A professora elogiou o desenho de Mel com muito carinho. Que sensação costuma vir com um elogio?',
  },
  {
    id: 'livro_sozinho',
    cena: 'livro_sozinho',
    titulo: 'Cantinho silencioso',
    historia: 'Depois de um dia bem agitado, Sam escolheu sentar numa almofada macia olhando um livro em silêncio.',
    pergunta: 'Como Sam pode estar se sentindo nesse cantinho?',
    opcoesFacil: ['calmo', 'bravo', 'com_medo'],
    opcoesNormal: ['calmo', 'feliz', 'bravo', 'com_medo'],
    emocoesAceitas: ['calmo', 'feliz'],
    feedbackPorEmocao: {
      calmo: 'Perfeito! Um cantinho silencioso e confortável ajuda muito a se sentir calmo.',
      feliz: 'Sim! Estar num lugar gostoso fazendo algo que a gente escolheu pode trazer calma e alegria.',
    },
    dicaGentil: 'Pense numa almofada macia e num ambiente silencioso depois de um dia cheio. Qual carinha mostra tranquilidade?',
  },
  {
    id: 'amigo_sem_vez',
    cena: 'amigo_sem_vez',
    titulo: 'Na fila do balanço',
    historia: 'Gabi estava esperando sua vez no balanço, e outra criança passou na frente sem avisar.',
    pergunta: 'Como Gabi pode estar se sentindo?',
    opcoesFacil: ['bravo', 'triste', 'feliz'],
    opcoesNormal: ['bravo', 'triste', 'surpreso', 'feliz'],
    emocoesAceitas: ['bravo', 'triste', 'surpreso'],
    feedbackPorEmocao: {
      bravo: 'Faz muito sentido! Quando alguém passa na frente na fila, é bem comum ficar bravo.',
      triste: 'Verdade! Também pode dar tristeza sentir que nossa vez não foi respeitada.',
      surpreso: 'Sim! Aconteceu sem avisar, então pode dar surpresa na hora também.',
    },
    dicaGentil: 'Gabi estava esperando sua vez direitinho e alguém passou na frente. Qual sentimento faz sentido nessa hora?',
  },
]
