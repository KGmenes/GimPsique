import {
  getAccentPalette,
  getClinicDisplayName,
  normalizeLogoFormato,
  sanitizeSafeImageUrl,
} from '@/lib/personalizacao'
import type {
  CorPrincipal,
  FaixaEtariaMaterial,
  FolhaExercicioConteudo,
  MapaMentalConteudo,
  Psicologo,
  TipoMaterialPaciente,
} from '@/types/database'

export const MATERIAL_DISCLAIMER_FOOTER =
  'Material de apoio preparado pelo seu psicólogo. Não substitui a sessão.'

export const FAIXA_ETARIA_OPTIONS: {
  id: FaixaEtariaMaterial
  label: string
  hint: string
}[] = [
  { id: 'crianca', label: 'Criança', hint: 'Linguagem bem simples e lúdica' },
  { id: 'adolescente', label: 'Adolescente / Jovem', hint: 'Tom leve, próximo e sem infantilizar' },
  { id: 'adulto', label: 'Adulto', hint: 'Claro, acolhedor e prático' },
]

export interface MaterialTemplateBundle {
  id: string
  tema: string
  label: string
  descricaoCurta: string
  mapaMental: MapaMentalConteudo
  folhaExercicio: FolhaExercicioConteudo
}

export const MATERIAL_TEMPLATES: MaterialTemplateBundle[] = [
  {
    id: 'ansiedade',
    tema: 'Ansiedade',
    label: 'Ansiedade',
    descricaoCurta: 'Sinais no corpo, pensamentos e estratégias de calma',
    mapaMental: {
      titulo: 'O que acontece comigo quando fico ansioso(a)',
      centro: 'Quando a ansiedade aparece',
      subtitulo_acolhedor:
        'Sentir ansiedade não é defeito: é o corpo tentando nos proteger. Conhecer os sinais ajuda a acalmar mais rápido.',
      ramificacoes: [
        {
          titulo: 'Sinais no corpo',
          itens: [
            'Coração acelerado ou aperto no peito',
            'Respiração curta ou rápida',
            'Mãos suando, frio na barriga ou tensão nos ombros',
          ],
        },
        {
          titulo: 'Pensamentos que aparecem',
          itens: [
            '"E se der tudo errado?"',
            'Sensação de urgência para resolver tudo agora',
            'Imaginar o pior cenário antes de acontecer',
          ],
        },
        {
          titulo: 'O que me ajuda na hora',
          itens: [
            'Respirar devagar: puxar em 4s, segurar 2s, soltar em 6s',
            'Observar 3 coisas ao redor para voltar ao presente',
            'Tomar água gelada ou lavar o rosto',
          ],
        },
        {
          titulo: 'O que posso fazer em casa',
          itens: [
            'Fazer pausas curtas longe das telas',
            'Escrever o que está me preocupando num papel',
            'Conversar com alguém de confiança',
          ],
        },
      ],
    },
    folhaExercicio: {
      titulo: 'Minha tarefa da semana: Acalmando a ansiedade',
      subtitulo_acolhedor: 'Pequenos momentos de pausa ajudam seu corpo a se sentir seguro novamente.',
      instrucao_simples:
        'Escolha 1 momento por dia para praticar 3 respirações lentas (puxa em 4s, solta em 6s) e marque os dias em que conseguiu fazer.',
      passos_praticos: [
        'Sente-se ou fique em pé de forma confortável e relaxe os ombros.',
        'Inspire pelo nariz contando até 4 devagar.',
        'Solte o ar pela boca contando até 6, como se soprasse uma vela bem devagar.',
        'Repita 3 vezes e perceba se o corpo ficou um pouco mais leve.',
      ],
      dias_checklist: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
      espaco_reflexao_titulo: 'Como foi praticar nesta semana?',
      perguntas_como_foi: [
        'Em qual momento do dia foi mais fácil fazer a pausa?',
        'O que você percebeu no seu corpo depois de respirar devagar?',
      ],
      frase_incentivo: 'Não precisa ser perfeito: cada pausa que você faz já é um grande cuidado com você.',
    },
  },
  {
    id: 'sono',
    tema: 'Sono',
    label: 'Sono',
    descricaoCurta: 'Higiene do sono e desacelerar antes de dormir',
    mapaMental: {
      titulo: 'Meu mapa para dormir melhor',
      centro: 'Uma noite mais tranquila',
      subtitulo_acolhedor:
        'O sono começa antes de deitar: avisar o cérebro que o dia está terminando faz toda a diferença.',
      ramificacoes: [
        {
          titulo: 'O que atrapalha meu sono',
          itens: [
            'Usar celular ou videogame na cama com luz forte',
            'Bebidas com cafeína ou energético à noite',
            'Ficar tentando resolver problemas na hora de deitar',
          ],
        },
        {
          titulo: 'Sinais de que preciso desacelerar',
          itens: [
            'Mente agitada mesmo com o corpo cansado',
            'Ficar rolando na cama olhando as horas',
            'Acordar sem energia no dia seguinte',
          ],
        },
        {
          titulo: 'Meu ritual de desligar',
          itens: [
            'Diminuir a luz do quarto 30 minutos antes',
            'Deixar o celular longe da cama',
            'Ouvir música calma, ler ou tomar um banho morno',
          ],
        },
        {
          titulo: 'Se o sono não vier',
          itens: [
            'Evitar olhar o relógio o tempo todo',
            'Fazer respiração lenta e soltar os músculos',
            'Anotar preocupações para pensar só amanhã',
          ],
        },
      ],
    },
    folhaExercicio: {
      titulo: 'Minha tarefa da semana: Ritual da noite',
      subtitulo_acolhedor: 'Vamos testar desligar as telas um pouco antes de dormir.',
      instrucao_simples:
        'Durante esta semana, tente deixar o celular de lado pelo menos 30 minutos antes de dormir e escolher uma atividade calma.',
      passos_praticos: [
        'Defina um horário aproximado para começar a desacelerar.',
        'Coloque o celular para carregar fora do alcance da cama.',
        'Escolha algo leve: ler, desenhar, ouvir som calmo ou alongar.',
        'Marque abaixo os dias em que conseguiu testar o ritual.',
      ],
      dias_checklist: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
      espaco_reflexao_titulo: 'Como foram suas noites nesta semana?',
      perguntas_como_foi: [
        'Qual atividade calma funcionou melhor antes de dormir?',
        'Você percebeu diferença ao acordar nos dias em que fez o ritual?',
      ],
      frase_incentivo: 'Cuidar do sono é recarregar sua energia emocional para o dia seguinte.',
    },
  },
  {
    id: 'tempo_de_tela',
    tema: 'Tempo de tela',
    label: 'Tempo de tela',
    descricaoCurta: 'Equilíbrio com celular, redes e jogos',
    mapaMental: {
      titulo: 'Equilíbrio com celular e telas',
      centro: 'Eu no comando do meu tempo',
      subtitulo_acolhedor:
        'Telas podem ser divertidas e úteis, mas o segredo é escolher quando usar em vez de ir no piloto automático.',
      ramificacoes: [
        {
          titulo: 'Quando uso no automático',
          itens: [
            'Quando estou entediado(a) ou cansado(a)',
            'Para fugir de uma tarefa chata ou difícil',
            'Logo ao acordar ou tarde da noite',
          ],
        },
        {
          titulo: 'Sinais de excesso de tela',
          itens: [
            'Olhos cansados ou dor de cabeça',
            'Irritação ao precisar parar de mexer',
            'Sensação de que o tempo sumiu',
          ],
        },
        {
          titulo: 'Combinados que funcionam',
          itens: [
            'Usar despertador de pausa (ex.: a cada 30–40 min)',
            'Silenciar notificações que não são urgentes',
            'Ter horários sem tela (refeições e antes de dormir)',
          ],
        },
        {
          titulo: 'Coisas boas fora da tela',
          itens: [
            'Ouvir música, caminhar ou mexer o corpo',
            'Conversar pessoalmente com amigos ou família',
            'Desenhar, cozinhar, ler ou descansar de verdade',
          ],
        },
      ],
    },
    folhaExercicio: {
      titulo: 'Minha tarefa da semana: Pausas sem tela',
      subtitulo_acolhedor: 'Experimentar pequenos momentos longe das notificações.',
      instrucao_simples:
        'Escolha 1 bloco de 30 minutos por dia para ficar sem celular/telas fazendo algo que você goste ou apenas descansando.',
      passos_praticos: [
        'Escolha o horário do dia mais realista para sua pausa sem tela.',
        'Deixe o aparelho em outro cômodo ou no modo silencioso.',
        'Faça uma atividade fora da tela (lazer, esporte, conversa ou descanso).',
        'Marque os dias em que conseguiu cumprir sua pausa.',
      ],
      dias_checklist: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
      espaco_reflexao_titulo: 'O que você notou nessas pausas?',
      perguntas_como_foi: [
        'Foi difícil ou mais tranquilo do que você imaginava ficar sem tela?',
        'O que você gostou de fazer durante esse tempo?',
      ],
      frase_incentivo: 'Seu tempo e sua atenção valem muito. Escolher como usá-los é um superpoder.',
    },
  },
  {
    id: 'autoestima',
    tema: 'Autoestima',
    label: 'Autoestima',
    descricaoCurta: 'Autocompaixão, forças pessoais e falar melhor consigo',
    mapaMental: {
      titulo: 'Olhando para mim com mais gentileza',
      centro: 'Meu valor não depende da perfeição',
      subtitulo_acolhedor:
        'Falar consigo mesmo(a) do jeito que você falaria com um bom amigo muda como você se sente.',
      ramificacoes: [
        {
          titulo: 'Armadilhas da autocrítica',
          itens: [
            'Me comparar o tempo todo com outras pessoas',
            'Focar só no erro e esquecer o que fiz bem',
            'Achar que preciso acertar de primeira sempre',
          ],
        },
        {
          titulo: 'Minhas qualidades e forças',
          itens: [
            'Coisas em que eu me esforço de verdade',
            'Jeitos carinhosos como trato quem eu gosto',
            'Desafios que eu já superei antes',
          ],
        },
        {
          titulo: 'Como falar melhor comigo',
          itens: [
            'Trocar "eu sou um fracasso" por "estou aprendendo"',
            'Perguntar: "o que eu diria a um amigo nessa situação?"',
            'Reconhecer um pequeno avanço por dia',
          ],
        },
        {
          titulo: 'Atitudes que me fortalecem',
          itens: [
            'Fazer algo que eu gosto sem me cobrar resultado',
            'Dizer "não" quando algo me faz mal',
            'Celebrar pequenas conquistas da semana',
          ],
        },
      ],
    },
    folhaExercicio: {
      titulo: 'Minha tarefa da semana: Diário de pequenas vitórias',
      subtitulo_acolhedor: 'Treinar o olhar para notar também o que deu certo no seu dia.',
      instrucao_simples:
        'Ao final de cada dia, pense em 1 coisa pequena que você fez bem, superou ou de que se orgulhou (mesmo que pareça simples).',
      passos_praticos: [
        'No fim do dia, reserve 2 minutos só para você.',
        'Lembre de 1 atitude legal, esforço ou cuidado que você teve hoje.',
        'Marque o dia no quadro abaixo para registrar seu hábito.',
        'Anote abaixo pelo menos duas vitórias que quiser trazer para a próxima sessão.',
      ],
      dias_checklist: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
      espaco_reflexao_titulo: 'Pequenas vitórias desta semana',
      perguntas_como_foi: [
        'Quais foram 2 ou 3 coisas boas que você conseguiu fazer esta semana?',
        'Como foi perceber seus acertos em vez de focar só nos erros?',
      ],
      frase_incentivo: 'Você está em construção, e merecer carinho não exige ser perfeito(a).',
    },
  },
  {
    id: 'respiracao',
    tema: 'Respiração e relaxamento',
    label: 'Respiração e relaxamento',
    descricaoCurta: 'Técnicas rápidas para acalmar corpo e mente',
    mapaMental: {
      titulo: 'Meu kit rápido de calma',
      centro: 'Respirar e voltar para o presente',
      subtitulo_acolhedor:
        'A respiração é o controle remoto natural do nosso corpo: quando ela desacelera, a mente acompanha.',
      ramificacoes: [
        {
          titulo: 'Respiração 4–2–6',
          itens: [
            'Puxe o ar pelo nariz contando até 4',
            'Segure suavemente contando até 2',
            'Solte bem devagar pela boca contando até 6',
          ],
        },
        {
          titulo: 'Relaxar o corpo',
          itens: [
            'Soltar o maxilar e descruzar a testa',
            'Abaixar os ombros longe das orelhas',
            'Abrir e fechar as mãos devagar 3 vezes',
          ],
        },
        {
          titulo: 'Âncora dos 5 sentidos',
          itens: [
            'Olhar 3 cores diferentes ao seu redor',
            'Tocar 2 texturas (roupa, cadeira, mesa)',
            'Ouvir 1 som calmo ou distante',
          ],
        },
        {
          titulo: 'Quando usar meu kit',
          itens: [
            'Antes de uma prova, conversa difícil ou apresentação',
            'Quando sentir raiva ou vontade de explodir',
            'Antes de dormir para desacelerar',
          ],
        },
      ],
    },
    folhaExercicio: {
      titulo: 'Minha tarefa da semana: Treino de calma',
      subtitulo_acolhedor: 'Praticar quando estamos calmos deixa a técnica fácil na hora do aperto.',
      instrucao_simples:
        'Pratique a respiração 4–2–6 ou a âncora dos sentidos 1 vez ao dia durante 2 minutinhos e marque cada dia feito.',
      passos_praticos: [
        'Escolha um lugar tranquilo (pode ser na cama, no sofá ou na cadeira).',
        'Faça 4 ciclos de respiração lenta (4s entra, 2s pausa, 6s sai).',
        'Relaxe ombros, mãos e mandíbula ao soltar o ar.',
        'Marque o dia no quadro abaixo.',
      ],
      dias_checklist: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
      espaco_reflexao_titulo: 'Como foi experimentar essas técnicas?',
      perguntas_como_foi: [
        'Qual técnica de relaxamento você gostou mais?',
        'Você chegou a usar em algum momento de estresse nesta semana?',
      ],
      frase_incentivo: 'Respirar fundo por 1 minuto já muda o ritmo do seu dia.',
    },
  },
  {
    id: 'estudos',
    tema: 'Rotina de estudos',
    label: 'Rotina de estudos',
    descricaoCurta: 'Organizar blocos curtos sem procrastinar nem sobrecarregar',
    mapaMental: {
      titulo: 'Estudar sem me sobrecarregar',
      centro: 'Um bloco pequeno de cada vez',
      subtitulo_acolhedor:
        'Estudar bem não é ficar horas sem parar: é fazer blocos curtos com foco e descansar sem culpa.',
      ramificacoes: [
        {
          titulo: 'Antes de começar',
          itens: [
            'Escolher apenas 1 matéria ou tarefa por vez',
            'Deixar água e material prontos na mesa',
            'Colocar o celular no silencioso e fora da vista',
          ],
        },
        {
          titulo: 'Durante o estudo',
          itens: [
            'Usar blocos curtos (ex.: 20 ou 25 minutos)',
            'Anotar dúvidas em vez de travar nelas',
            'Começar pela parte mais simples para pegar ritmo',
          ],
        },
        {
          titulo: 'Pausas inteligentes',
          itens: [
            'Fazer 5 minutos de pausa entre blocos',
            'Levantar, alongar e beber água',
            'Evitar abrir vídeos curtos na pausa (eles prendem)',
          ],
        },
        {
          titulo: 'Depois de terminar',
          itens: [
            'Riscar a tarefa da lista para sentir o avanço',
            'Descansar e fazer lazer sem culpa',
            'Deixar anotado o primeiro passo de amanhã',
          ],
        },
      ],
    },
    folhaExercicio: {
      titulo: 'Minha tarefa da semana: Blocos leves de estudo',
      subtitulo_acolhedor: 'Menos peso para começar, mais constância durante a semana.',
      instrucao_simples:
        'Em cada dia de estudo desta semana, faça pelo menos 1 bloco focado de 20 minutos sem celular e depois faça 5 minutos de pausa.',
      passos_praticos: [
        'Escreva em uma linha qual é a única meta daquele bloco de 20 min.',
        'Deixe o celular longe e ligue um cronômetro de 20 minutos.',
        'Ao tocar o alarme, faça uma pausa real de 5 minutos (água/alongamento).',
        'Marque os dias em que conseguiu fazer pelo menos 1 bloco.',
      ],
      dias_checklist: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
      espaco_reflexao_titulo: 'Como foi sua rotina de estudos?',
      perguntas_como_foi: [
        'Começar com apenas 20 minutos ajudou a vencer a procrastinação?',
        'O que mais atrapalhou ou mais ajudou sua concentração?',
      ],
      frase_incentivo: 'Constância leve vence maratonas cansativas. Um passo de cada vez!',
    },
  },
]

export function createBlankMapaMental(tema = ''): MapaMentalConteudo {
  return {
    titulo: tema.trim() ? `Meu mapa sobre ${tema.trim()}` : 'Meu Mapa Mental',
    centro: tema.trim() || 'Tema central',
    subtitulo_acolhedor: 'Um guia visual simples para você consultar sempre que precisar.',
    ramificacoes: [
      { titulo: 'Sinais no corpo', itens: [''] },
      { titulo: 'Pensamentos', itens: [''] },
      { titulo: 'O que me ajuda', itens: [''] },
      { titulo: 'O que fazer em casa', itens: [''] },
    ],
  }
}

export function createBlankFolhaExercicio(tema = ''): FolhaExercicioConteudo {
  return {
    titulo: tema.trim() ? `Minha tarefa da semana: ${tema.trim()}` : 'Minha tarefa da semana',
    subtitulo_acolhedor: 'Um passo leve por dia para praticar entre as sessões.',
    instrucao_simples: '',
    passos_praticos: [''],
    dias_checklist: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
    espaco_reflexao_titulo: 'Como foi praticar nesta semana?',
    perguntas_como_foi: ['O que você percebeu ao praticar?', 'O que funcionou melhor para você?'],
    frase_incentivo: 'Cada pequeno passo conta. Traga suas anotações para nossa próxima sessão!',
  }
}

export function parseMapaMental(raw: unknown): MapaMentalConteudo | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.titulo !== 'string') return null
  const ramRaw = Array.isArray(obj.ramificacoes) ? obj.ramificacoes : []
  return {
    titulo: obj.titulo.trim() || 'Mapa Mental',
    centro: String(obj.centro ?? obj.titulo).trim(),
    subtitulo_acolhedor: String(obj.subtitulo_acolhedor ?? '').trim(),
    ramificacoes: ramRaw
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r) => ({
        titulo: String(r.titulo ?? '').trim(),
        itens: Array.isArray(r.itens)
          ? r.itens.map((i) => String(i ?? '').trim()).filter(Boolean)
          : [],
      })),
  }
}

export function parseFolhaExercicio(raw: unknown): FolhaExercicioConteudo | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.titulo !== 'string') return null
  const dias = Array.isArray(obj.dias_checklist)
    ? obj.dias_checklist.map((d) => String(d ?? '').trim()).filter(Boolean)
    : []
  return {
    titulo: obj.titulo.trim() || 'Folha de Exercício',
    subtitulo_acolhedor: String(obj.subtitulo_acolhedor ?? '').trim(),
    instrucao_simples: String(obj.instrucao_simples ?? '').trim(),
    passos_praticos: Array.isArray(obj.passos_praticos)
      ? obj.passos_praticos.map((p) => String(p ?? '').trim()).filter(Boolean)
      : [],
    dias_checklist: dias.length > 0 ? dias : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
    espaco_reflexao_titulo:
      String(obj.espaco_reflexao_titulo ?? '').trim() || 'Como foi praticar nesta semana?',
    perguntas_como_foi: Array.isArray(obj.perguntas_como_foi)
      ? obj.perguntas_como_foi.map((q) => String(q ?? '').trim()).filter(Boolean)
      : [],
    frase_incentivo: String(obj.frase_incentivo ?? '').trim(),
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export type MaterialIconKey =
  | 'cloud'
  | 'moon'
  | 'screen'
  | 'heart'
  | 'wind'
  | 'book'
  | 'home'
  | 'sparkle'
  | 'target'
  | 'star'

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function getTopicIconKey(tema: string | null | undefined): MaterialIconKey {
  const norm = normalizeForMatch(tema ?? '')
  if (norm.includes('sono') || norm.includes('dormir') || norm.includes('insonia')) return 'moon'
  if (norm.includes('tela') || norm.includes('celular') || norm.includes('jogo') || norm.includes('internet'))
    return 'screen'
  if (norm.includes('autoestima') || norm.includes('amor') || norm.includes('emoc')) return 'heart'
  if (norm.includes('respir') || norm.includes('relax') || norm.includes('calma')) return 'wind'
  if (norm.includes('estud') || norm.includes('escola') || norm.includes('prova') || norm.includes('foco'))
    return 'book'
  if (norm.includes('ansied') || norm.includes('medo') || norm.includes('preocup')) return 'cloud'
  return 'sparkle'
}

export function getBranchIconKey(titulo: string | null | undefined, idx: number): MaterialIconKey {
  const norm = normalizeForMatch(titulo ?? '')
  if (norm.includes('corpo') || norm.includes('sinal') || norm.includes('coracao') || norm.includes('qualid') || norm.includes('sentir'))
    return 'heart'
  if (norm.includes('pensament') || norm.includes('mente') || norm.includes('cabeca') || norm.includes('duvid'))
    return 'cloud'
  if (norm.includes('casa') || norm.includes('noite') || norm.includes('rotina') || norm.includes('dormir'))
    return 'home'
  if (norm.includes('respir') || norm.includes('relax') || norm.includes('calma') || norm.includes('pausa'))
    return 'wind'
  if (norm.includes('ajud') || norm.includes('forca') || norm.includes('kit') || norm.includes('ancora'))
    return 'sparkle'
  if (norm.includes('estud') || norm.includes('antes') || norm.includes('durante') || norm.includes('passo'))
    return 'book'
  if (norm.includes('tela') || norm.includes('celular') || norm.includes('tempo'))
    return 'screen'
  const fallbacks: MaterialIconKey[] = ['heart', 'cloud', 'sparkle', 'home', 'target', 'star']
  return fallbacks[idx % fallbacks.length]
}

function getSvgIconMarkup(icon: MaterialIconKey, color: string, size = 16): string {
  const common = `width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`
  switch (icon) {
    case 'heart':
      return `<svg ${common}><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`
    case 'cloud':
      return `<svg ${common}><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`
    case 'moon':
      return `<svg ${common}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`
    case 'screen':
      return `<svg ${common}><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>`
    case 'wind':
      return `<svg ${common}><path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/><path d="M9.8 4.4A2 2 0 1 1 11 8H2"/></svg>`
    case 'book':
      return `<svg ${common}><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`
    case 'home':
      return `<svg ${common}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`
    case 'target':
      return `<svg ${common}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>`
    case 'star':
      return `<svg ${common}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
    case 'sparkle':
    default:
      return `<svg ${common}><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`
  }
}

const BRANCH_SOFT_COLORS = [
  { bg: '#eff6ff', border: '#93c5fd', title: '#1e3a8a', dot: '#2563eb' },
  { bg: '#ecfdf5', border: '#6ee7b7', title: '#065f46', dot: '#059669' },
  { bg: '#f5f3ff', border: '#c4b5fd', title: '#4c1d95', dot: '#7c3aed' },
  { bg: '#fff7ed', border: '#fdba74', title: '#9a3412', dot: '#ea580c' },
  { bg: '#fdf2f8', border: '#f9a8d4', title: '#831843', dot: '#db2777' },
  { bg: '#f0f9ff', border: '#7dd3fc', title: '#0c4a6e', dot: '#0284c7' },
]

/**
 * Abre visualização limpa pronta para imprimir (A4).
 */
export function printMaterialPacientePdf(params: {
  psicologo: Psicologo | null
  tipo: TipoMaterialPaciente
  tema?: string | null
  corTema: CorPrincipal | string | null | undefined
  mapa?: MapaMentalConteudo | null
  folha?: FolhaExercicioConteudo | null
}) {
  const { psicologo, tipo, tema, corTema, mapa, folha } = params
  const palette = getAccentPalette(corTema || psicologo?.cor_principal)
  const clinicName = getClinicDisplayName(psicologo)
  const profName = (psicologo?.nome ?? '').trim()
  const crp = (psicologo?.crp ?? '').trim()
  const logoUrl = sanitizeSafeImageUrl(psicologo?.logo_url) ?? ''
  const logoRadius = normalizeLogoFormato(psicologo?.logo_formato) === 'redondo' ? '9999px' : '12px'
  const topicIcon = getTopicIconKey(tema || mapa?.titulo || folha?.titulo)

  const docTitle = tipo === 'mapa_mental' ? mapa?.titulo ?? 'Mapa Mental' : folha?.titulo ?? 'Folha de Exercício'

  const renderBranchCardHtml = (ram: { titulo: string; itens: string[] }, idx: number) => {
    const tone = BRANCH_SOFT_COLORS[idx % BRANCH_SOFT_COLORS.length]
    const bIcon = getBranchIconKey(ram.titulo, idx)
    return `
      <div style="background:${tone.bg};border:2px solid ${tone.border};border-radius:20px;padding:14px 16px;break-inside:avoid;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:10px;background:#ffffff;border:1.5px solid ${tone.border};flex-shrink:0;">
            ${getSvgIconMarkup(bIcon, tone.dot, 15)}
          </span>
          <h2 style="margin:0;font-size:14.5px;font-weight:700;color:${tone.title};">${escapeHtml(ram.titulo)}</h2>
        </div>
        <ul style="margin:0;padding-left:18px;color:#1e293b;font-size:12.5px;line-height:1.55;">
          ${ram.itens.map((it) => `<li style="margin-bottom:5px;">${escapeHtml(it)}</li>`).join('')}
        </ul>
      </div>
    `
  }

  const bodyHtml =
    tipo === 'mapa_mental' && mapa
      ? (() => {
          const hasRadialFour = mapa.ramificacoes.length >= 3
          const topBranches = hasRadialFour ? mapa.ramificacoes.slice(0, 2) : []
          const bottomBranches = hasRadialFour ? mapa.ramificacoes.slice(2) : mapa.ramificacoes

          return `
            <div style="text-align:center;margin-bottom:16px;">
              <h1 style="margin:0;font-size:23px;color:${palette.primaryDark};line-height:1.25;">${escapeHtml(mapa.titulo)}</h1>
              ${mapa.subtitulo_acolhedor ? `<p style="margin:6px auto 0;max-width:560px;font-size:13px;color:#475569;line-height:1.45;">${escapeHtml(mapa.subtitulo_acolhedor)}</p>` : ''}
            </div>

            ${
              topBranches.length > 0
                ? `
                  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;">
                    ${topBranches.map((ram, idx) => renderBranchCardHtml(ram, idx)).join('')}
                  </div>
                  <svg viewBox="0 0 600 44" style="display:block;width:100%;height:38px;overflow:visible;" aria-hidden="true">
                    <path d="M 150 0 C 150 28, 250 18, 275 44" fill="none" stroke="${BRANCH_SOFT_COLORS[0].dot}" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
                    <path d="M 450 0 C 450 28, 350 18, 325 44" fill="none" stroke="${BRANCH_SOFT_COLORS[1].dot}" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
                    <circle cx="150" cy="4" r="4.5" fill="${BRANCH_SOFT_COLORS[0].dot}"/>
                    <circle cx="450" cy="4" r="4.5" fill="${BRANCH_SOFT_COLORS[1].dot}"/>
                  </svg>
                `
                : ''
            }

            <div style="display:flex;justify-content:center;margin:${topBranches.length > 0 ? '0' : '12px 0 0'};">
              <div style="display:inline-flex;align-items:center;gap:10px;background:linear-gradient(135deg,${palette.primaryDark},${palette.primary});color:#ffffff;padding:14px 26px;border-radius:999px;font-size:16px;font-weight:700;text-align:center;box-shadow:0 10px 22px -10px ${palette.primary};max-width:460px;">
                <span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:999px;background:rgba(255,255,255,0.2);flex-shrink:0;">
                  ${getSvgIconMarkup(topicIcon, '#ffffff', 17)}
                </span>
                <span>${escapeHtml(mapa.centro)}</span>
              </div>
            </div>

            <svg viewBox="0 0 600 44" style="display:block;width:100%;height:38px;overflow:visible;" aria-hidden="true">
              <path d="M 275 0 C 250 26, 150 16, 150 44" fill="none" stroke="${BRANCH_SOFT_COLORS[hasRadialFour ? 2 : 0].dot}" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
              ${
                bottomBranches.length > 1
                  ? `<path d="M 325 0 C 350 26, 450 16, 450 44" fill="none" stroke="${BRANCH_SOFT_COLORS[hasRadialFour ? 3 : 1].dot}" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
                     <circle cx="450" cy="40" r="4.5" fill="${BRANCH_SOFT_COLORS[hasRadialFour ? 3 : 1].dot}"/>`
                  : ''
              }
              <circle cx="150" cy="40" r="4.5" fill="${BRANCH_SOFT_COLORS[hasRadialFour ? 2 : 0].dot}"/>
            </svg>

            <div style="display:grid;grid-template-columns:repeat(${bottomBranches.length === 1 ? 1 : 2},minmax(0,1fr));gap:16px;">
              ${bottomBranches.map((ram, idx) => renderBranchCardHtml(ram, hasRadialFour ? idx + 2 : idx)).join('')}
            </div>
          `
        })()
      : folha
        ? `
          <div style="margin-bottom:18px;">
            <span style="display:inline-block;background:${palette.softBg};color:${palette.primaryDark};border:1px solid ${palette.softBorder};border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
              Exercício para casa
            </span>
            <h1 style="margin:10px 0 0;font-size:23px;color:${palette.primaryDark};line-height:1.25;">${escapeHtml(folha.titulo)}</h1>
            ${folha.subtitulo_acolhedor ? `<p style="margin:6px 0 0;font-size:13.5px;color:#475569;line-height:1.5;">${escapeHtml(folha.subtitulo_acolhedor)}</p>` : ''}
          </div>

          <div style="background:${palette.softBg};border:1.5px solid ${palette.softBorder};border-radius:16px;padding:16px 18px;margin-bottom:16px;">
            <p style="margin:0 0 6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:${palette.primary};">Como fazer</p>
            <p style="margin:0;font-size:14px;color:#0f172a;line-height:1.55;">${escapeHtml(folha.instrucao_simples)}</p>
          </div>

          ${
            folha.passos_praticos.length > 0
              ? `
                <div style="border:1.5px solid #e2e8f0;border-radius:16px;padding:16px 18px;margin-bottom:16px;background:#ffffff;">
                  <p style="margin:0 0 10px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#334155;">Passo a passo</p>
                  <ol style="margin:0;padding-left:20px;font-size:13.5px;color:#1e293b;line-height:1.6;">
                    ${folha.passos_praticos.map((p) => `<li style="margin-bottom:6px;">${escapeHtml(p)}</li>`).join('')}
                  </ol>
                </div>
              `
              : ''
          }

          <div style="border:1.5px solid ${palette.softBorder};border-radius:16px;padding:16px 18px;margin-bottom:16px;background:#ffffff;">
            <p style="margin:0 0 12px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:${palette.primaryDark};">Marque os dias que você praticou</p>
            <div style="display:grid;grid-template-columns:repeat(${Math.max(1, folha.dias_checklist.length)},minmax(0,1fr));gap:8px;text-align:center;">
              ${folha.dias_checklist
                .map(
                  (dia) => `
                    <div style="border:1.5px solid #cbd5e1;border-radius:12px;padding:10px 4px;background:#f8fafc;">
                      <div style="font-size:12px;font-weight:700;color:#334155;margin-bottom:8px;">${escapeHtml(dia)}</div>
                      <div style="width:24px;height:24px;border-radius:999px;border:2px solid ${palette.primary};margin:0 auto;background:#ffffff;"></div>
                    </div>
                  `,
                )
                .join('')}
            </div>
          </div>

          <div style="border:1.5px solid #e2e8f0;border-radius:16px;padding:16px 18px;margin-bottom:16px;background:#ffffff;">
            <p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(folha.espaco_reflexao_titulo)}</p>
            ${folha.perguntas_como_foi
              .map(
                (q) => `
                  <div style="margin-bottom:14px;">
                    <p style="margin:0 0 10px;font-size:13px;color:#334155;font-weight:600;">${escapeHtml(q)}</p>
                    <div style="border-bottom:1px dashed #94a3b8;height:22px;margin-bottom:8px;"></div>
                    <div style="border-bottom:1px dashed #94a3b8;height:22px;"></div>
                  </div>
                `,
              )
              .join('')}
          </div>

          ${
            folha.frase_incentivo
              ? `
                <div style="background:${palette.softBg};border-left:4px solid ${palette.primary};border-radius:10px;padding:12px 16px;font-size:13px;font-style:italic;color:${palette.primaryDark};">
                  &ldquo;${escapeHtml(folha.frase_incentivo)}&rdquo;
                </div>
              `
              : ''
          }
        `
        : ''

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page { max-width: 780px; margin: 0 auto; padding: 12px 4px; }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      border-bottom: 2px solid ${palette.softBorder};
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 11px;
      color: #64748b;
    }
    .no-print {
      text-align: center;
      margin-bottom: 14px;
    }
    .print-btn {
      background: ${palette.primary};
      color: #ffffff;
      border: 0;
      border-radius: 10px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="no-print">
      <button class="print-btn" onclick="window.print()">Imprimir / Salvar em PDF</button>
    </div>

    <div class="header">
      <div style="display:flex;align-items:center;gap:12px;">
        ${
          logoUrl
            ? `<img src="${escapeHtml(logoUrl)}" alt="" style="width:46px;height:46px;object-fit:cover;border-radius:${logoRadius};border:1px solid #e2e8f0;" />`
            : ''
        }
        <div>
          <div style="font-size:15px;font-weight:700;color:${palette.primaryDark};">${escapeHtml(clinicName)}</div>
          <div style="font-size:12px;color:#475569;">
            ${profName && profName.toLowerCase() !== clinicName.toLowerCase() ? `${escapeHtml(profName)} • ` : ''}${crp ? `CRP ${escapeHtml(crp)}` : 'Psicologia Clínica'}
          </div>
        </div>
      </div>
      <div style="font-size:11px;font-weight:700;color:${palette.primary};background:${palette.softBg};padding:6px 12px;border-radius:999px;border:1px solid ${palette.softBorder};">
        ${tipo === 'mapa_mental' ? 'Mapa Mental' : 'Exercício para Casa'}
      </div>
    </div>

    ${bodyHtml}

    <div class="footer">
      <span>${escapeHtml(MATERIAL_DISCLAIMER_FOOTER)}</span>
      <span style="white-space:nowrap;font-weight:600;color:#94a3b8;">Gerado pelo GimPsique</span>
    </div>
  </div>
</body>
</html>`

  const win = window.open('', '_blank', 'width=920,height=780')
  if (!win) return false
  win.document.open()
  win.document.write(html)
  win.document.close()
  win.focus()
  window.setTimeout(() => {
    try {
      win.print()
    } catch {
      // usuário pode clicar no botão imprimir manualmente
    }
  }, 350)
  return true
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let current = words[0]
  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`
    if (ctx.measureText(test).width <= maxWidth) {
      current = test
    } else {
      lines.push(current)
      current = words[i]
    }
  }
  lines.push(current)
  return lines
}

function loadImageOptional(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src?.trim()) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function sanitizeFileSlug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'material'
  )
}

function drawVectorIcon(
  ctx: CanvasRenderingContext2D,
  icon: MaterialIconKey,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(2, size * 0.11)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const r = size / 2

  switch (icon) {
    case 'heart': {
      ctx.beginPath()
      ctx.moveTo(cx, cy + r * 0.72)
      ctx.bezierCurveTo(cx - r * 1.15, cy + r * 0.1, cx - r * 1.0, cy - r * 0.85, cx, cy - r * 0.22)
      ctx.bezierCurveTo(cx + r * 1.0, cy - r * 0.85, cx + r * 1.15, cy + r * 0.1, cx, cy + r * 0.72)
      ctx.stroke()
      break
    }
    case 'cloud': {
      ctx.beginPath()
      ctx.arc(cx - r * 0.35, cy + r * 0.15, r * 0.38, Math.PI * 0.5, Math.PI * 1.5)
      ctx.arc(cx - r * 0.05, cy - r * 0.15, r * 0.44, Math.PI, Math.PI * 2)
      ctx.arc(cx + r * 0.42, cy + r * 0.12, r * 0.36, -Math.PI * 0.5, Math.PI * 0.5)
      ctx.closePath()
      ctx.stroke()
      break
    }
    case 'moon': {
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.75, 0.45 * Math.PI, 1.85 * Math.PI, false)
      ctx.quadraticCurveTo(cx - r * 0.05, cy - r * 0.05, cx + r * 0.12, cy + r * 0.73)
      ctx.stroke()
      break
    }
    case 'screen': {
      drawRoundedRect(ctx, cx - r * 0.52, cy - r * 0.8, r * 1.04, r * 1.6, r * 0.2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy + r * 0.5, r * 0.08, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'wind': {
      ctx.beginPath()
      ctx.moveTo(cx - r * 0.8, cy - r * 0.25)
      ctx.lineTo(cx + r * 0.4, cy - r * 0.25)
      ctx.arc(cx + r * 0.4, cy - r * 0.5, r * 0.25, Math.PI * 0.5, -Math.PI * 0.8, true)
      ctx.moveTo(cx - r * 0.8, cy + r * 0.18)
      ctx.lineTo(cx + r * 0.65, cy + r * 0.18)
      ctx.arc(cx + r * 0.65, cy + r * 0.43, r * 0.25, -Math.PI * 0.5, Math.PI * 0.8, false)
      ctx.stroke()
      break
    }
    case 'book': {
      ctx.beginPath()
      ctx.moveTo(cx, cy - r * 0.55)
      ctx.lineTo(cx, cy + r * 0.7)
      ctx.moveTo(cx, cy - r * 0.55)
      ctx.quadraticCurveTo(cx - r * 0.45, cy - r * 0.75, cx - r * 0.85, cy - r * 0.55)
      ctx.lineTo(cx - r * 0.85, cy + r * 0.58)
      ctx.quadraticCurveTo(cx - r * 0.42, cy + r * 0.42, cx, cy + r * 0.7)
      ctx.moveTo(cx, cy - r * 0.55)
      ctx.quadraticCurveTo(cx + r * 0.45, cy - r * 0.75, cx + r * 0.85, cy - r * 0.55)
      ctx.lineTo(cx + r * 0.85, cy + r * 0.58)
      ctx.quadraticCurveTo(cx + r * 0.42, cy + r * 0.42, cx, cy + r * 0.7)
      ctx.stroke()
      break
    }
    case 'home': {
      ctx.beginPath()
      ctx.moveTo(cx - r * 0.82, cy - r * 0.05)
      ctx.lineTo(cx, cy - r * 0.78)
      ctx.lineTo(cx + r * 0.82, cy - r * 0.05)
      ctx.moveTo(cx - r * 0.6, cy - r * 0.15)
      ctx.lineTo(cx - r * 0.6, cy + r * 0.72)
      ctx.lineTo(cx + r * 0.6, cy + r * 0.72)
      ctx.lineTo(cx + r * 0.6, cy - r * 0.15)
      ctx.stroke()
      break
    }
    case 'target': {
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.14, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'star':
    case 'sparkle':
    default: {
      ctx.beginPath()
      ctx.moveTo(cx, cy - r * 0.85)
      ctx.quadraticCurveTo(cx + r * 0.12, cy - r * 0.12, cx + r * 0.85, cy)
      ctx.quadraticCurveTo(cx + r * 0.12, cy + r * 0.12, cx, cy + r * 0.85)
      ctx.quadraticCurveTo(cx - r * 0.12, cy + r * 0.12, cx - r * 0.85, cy)
      ctx.quadraticCurveTo(cx - r * 0.12, cy - r * 0.12, cx, cy - r * 0.85)
      ctx.stroke()
      break
    }
  }
  ctx.restore()
}

interface MaterialRenderParams {
  psicologo: Psicologo | null
  tipo: TipoMaterialPaciente
  tema?: string | null
  corTema: CorPrincipal | string | null | undefined
  mapa?: MapaMentalConteudo | null
  folha?: FolhaExercicioConteudo | null
}

async function renderMaterialToCanvas(params: MaterialRenderParams): Promise<{
  canvas: HTMLCanvasElement
  fileBase: string
} | null> {
  const { psicologo, tipo, tema, corTema, mapa, folha } = params
  const palette = getAccentPalette(corTema || psicologo?.cor_principal)
  const clinicName = getClinicDisplayName(psicologo)
  const profName = (psicologo?.nome ?? '').trim()
  const crp = (psicologo?.crp ?? '').trim()
  const logoImg = await loadImageOptional(psicologo?.logo_url)
  const topicIcon = getTopicIconKey(tema || mapa?.titulo || folha?.titulo)

  const W = 1200
  const PAD = 64
  const contentW = W - PAD * 2

  // Canvas de medição para calcular a altura exata sem cortar texto
  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')
  if (!mctx) return null

  const colW = (contentW - 36) / 2
  const measureBranchHeight = (ram: { titulo: string; itens: string[] } | undefined): number => {
    if (!ram) return 0
    let cardH = 82
    mctx.font = '19px "Segoe UI", Arial, sans-serif'
    for (const item of ram.itens) {
      const lines = wrapTextLines(mctx, item, colW - 76)
      cardH += Math.max(1, lines.length) * 27 + 10
    }
    return Math.max(176, cardH + 22)
  }

  let totalHeight = 148 // header
  if (tipo === 'mapa_mental' && mapa) {
    mctx.font = 'bold 36px "Segoe UI", Arial, sans-serif'
    const titleLines = wrapTextLines(mctx, mapa.titulo, contentW)
    mctx.font = '20px "Segoe UI", Arial, sans-serif'
    const subLines = mapa.subtitulo_acolhedor
      ? wrapTextLines(mctx, mapa.subtitulo_acolhedor, contentW - 80)
      : []
    mctx.font = 'bold 25px "Segoe UI", Arial, sans-serif'
    const centerLines = wrapTextLines(mctx, mapa.centro, 470)
    const centerH = Math.max(76, centerLines.length * 32 + 38)

    totalHeight += titleLines.length * 44 + subLines.length * 28 + 40

    const hasRadialFour = mapa.ramificacoes.length >= 3
    if (hasRadialFour) {
      const topH = Math.max(
        measureBranchHeight(mapa.ramificacoes[0]),
        measureBranchHeight(mapa.ramificacoes[1]),
      )
      totalHeight += topH + 62 + centerH + 62
      const rest = mapa.ramificacoes.slice(2)
      const restRows = Math.ceil(rest.length / 2)
      for (let r = 0; r < restRows; r += 1) {
        const rowH = Math.max(
          measureBranchHeight(rest[r * 2]),
          measureBranchHeight(rest[r * 2 + 1]),
        )
        totalHeight += rowH + 28
      }
    } else {
      totalHeight += centerH + 62
      const rowH = Math.max(
        measureBranchHeight(mapa.ramificacoes[0]),
        measureBranchHeight(mapa.ramificacoes[1]),
      )
      totalHeight += rowH + 28
    }
    totalHeight += 116 // footer
  } else if (folha) {
    mctx.font = 'bold 36px "Segoe UI", Arial, sans-serif'
    const titleLines = wrapTextLines(mctx, folha.titulo, contentW)
    mctx.font = '20px "Segoe UI", Arial, sans-serif'
    const subLines = folha.subtitulo_acolhedor
      ? wrapTextLines(mctx, folha.subtitulo_acolhedor, contentW)
      : []
    const instrLines = wrapTextLines(mctx, folha.instrucao_simples, contentW - 56)
    totalHeight += titleLines.length * 44 + subLines.length * 28 + 70
    totalHeight += instrLines.length * 30 + 90 // caixa instrução

    if (folha.passos_praticos.length > 0) {
      let stepsH = 72
      for (const p of folha.passos_praticos) {
        const lines = wrapTextLines(mctx, p, contentW - 84)
        stepsH += Math.max(1, lines.length) * 28 + 14
      }
      totalHeight += stepsH + 28
    }

    totalHeight += 170 // checklist 7 dias

    let refH = 84
    for (const q of folha.perguntas_como_foi) {
      const qLines = wrapTextLines(mctx, q, contentW - 56)
      refH += qLines.length * 28 + 94
    }
    totalHeight += refH + 28

    if (folha.frase_incentivo) {
      const incLines = wrapTextLines(mctx, folha.frase_incentivo, contentW - 60)
      totalHeight += incLines.length * 28 + 64
    }
    totalHeight += 110 // footer
  }

  const H = Math.max(1180, Math.ceil(totalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Fundo branco limpo + barra superior na cor escolhida
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = palette.primary
  ctx.fillRect(0, 0, W, 14)

  // Cabeçalho com logo/nome do psicólogo
  let headerX = PAD
  if (logoImg) {
    ctx.save()
    drawRoundedRect(
      ctx,
      PAD,
      38,
      64,
      64,
      normalizeLogoFormato(psicologo?.logo_formato) === 'redondo' ? 32 : 14,
    )
    ctx.clip()
    ctx.drawImage(logoImg, PAD, 38, 64, 64)
    ctx.restore()
    headerX = PAD + 80
  }

  ctx.fillStyle = palette.primaryDark
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif'
  ctx.fillText(clinicName, headerX, 66)

  ctx.fillStyle = '#475569'
  ctx.font = '18px "Segoe UI", Arial, sans-serif'
  const subProf = [
    profName && profName.toLowerCase() !== clinicName.toLowerCase() ? profName : '',
    crp ? `CRP ${crp}` : 'Psicologia Clínica',
  ]
    .filter(Boolean)
    .join(' • ')
  ctx.fillText(subProf, headerX, 94)

  // Selo de tipo no canto direito com ícone do tema
  const pillText = tipo === 'mapa_mental' ? 'Mapa Mental' : 'Exercício para Casa'
  ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif'
  const pillW = ctx.measureText(pillText).width + 58
  const pillX = W - PAD - pillW
  drawRoundedRect(ctx, pillX, 48, pillW, 38, 19)
  ctx.fillStyle = palette.softBg
  ctx.fill()
  ctx.strokeStyle = palette.softBorder
  ctx.lineWidth = 2
  ctx.stroke()
  drawVectorIcon(ctx, topicIcon, pillX + 22, 67, 18, palette.primary)
  ctx.fillStyle = palette.primaryDark
  ctx.fillText(pillText, pillX + 40, 73)

  // Linha divisória do cabeçalho
  ctx.strokeStyle = palette.softBorder
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(PAD, 122)
  ctx.lineTo(W - PAD, 122)
  ctx.stroke()

  let cursorY = 166

  const drawBranchCard = (
    ram: { titulo: string; itens: string[] },
    idx: number,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => {
    const tone = BRANCH_SOFT_COLORS[idx % BRANCH_SOFT_COLORS.length]
    const bIcon = getBranchIconKey(ram.titulo, idx)

    drawRoundedRect(ctx, x, y, w, h, 26)
    ctx.fillStyle = tone.bg
    ctx.fill()
    ctx.strokeStyle = tone.border
    ctx.lineWidth = 3
    ctx.stroke()

    // Medalha de ícone + título da ramificação
    drawRoundedRect(ctx, x + 20, y + 18, 40, 40, 12)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.strokeStyle = tone.border
    ctx.lineWidth = 2
    ctx.stroke()
    drawVectorIcon(ctx, bIcon, x + 40, y + 38, 22, tone.dot)

    ctx.fillStyle = tone.title
    ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(ram.titulo, x + 72, y + 45)

    let itemY = y + 84
    ctx.font = '19px "Segoe UI", Arial, sans-serif'
    for (const item of ram.itens) {
      ctx.beginPath()
      ctx.arc(x + 32, itemY - 6, 4.5, 0, Math.PI * 2)
      ctx.fillStyle = tone.dot
      ctx.fill()
      ctx.fillStyle = '#1e293b'
      const lines = wrapTextLines(ctx, item, w - 76)
      for (const line of lines) {
        ctx.fillText(line, x + 48, itemY)
        itemY += 27
      }
      itemY += 10
    }
  }

  if (tipo === 'mapa_mental' && mapa) {
    // Título centralizado
    ctx.fillStyle = palette.primaryDark
    ctx.font = 'bold 36px "Segoe UI", Arial, sans-serif'
    ctx.textAlign = 'center'
    for (const line of wrapTextLines(ctx, mapa.titulo, contentW)) {
      ctx.fillText(line, W / 2, cursorY)
      cursorY += 44
    }

    if (mapa.subtitulo_acolhedor) {
      cursorY += 4
      ctx.fillStyle = '#475569'
      ctx.font = '20px "Segoe UI", Arial, sans-serif'
      for (const line of wrapTextLines(ctx, mapa.subtitulo_acolhedor, contentW - 80)) {
        ctx.fillText(line, W / 2, cursorY)
        cursorY += 28
      }
    }

    cursorY += 22
    const hasRadialFour = mapa.ramificacoes.length >= 3
    const leftX = PAD
    const rightX = PAD + colW + 36
    const leftCenterX = leftX + colW / 2
    const rightCenterX = rightX + colW / 2

    if (hasRadialFour) {
      // Linha superior: 2 ramificações conectadas ao nó central no meio
      const topPair = [mapa.ramificacoes[0], mapa.ramificacoes[1]]
      const topH = Math.max(measureBranchHeight(topPair[0]), measureBranchHeight(topPair[1]))

      drawBranchCard(topPair[0], 0, leftX, cursorY, colW, topH)
      drawBranchCard(topPair[1], 1, rightX, cursorY, colW, topH)

      const topBottomY = cursorY + topH
      const hubY = topBottomY + 62

      // Conectores orgânicos de cima para o centro
      ctx.save()
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      ctx.strokeStyle = BRANCH_SOFT_COLORS[0].dot
      ctx.beginPath()
      ctx.moveTo(leftCenterX, topBottomY)
      ctx.bezierCurveTo(leftCenterX, topBottomY + 38, W / 2 - 90, hubY - 34, W / 2 - 70, hubY)
      ctx.stroke()

      ctx.strokeStyle = BRANCH_SOFT_COLORS[1].dot
      ctx.beginPath()
      ctx.moveTo(rightCenterX, topBottomY)
      ctx.bezierCurveTo(rightCenterX, topBottomY + 38, W / 2 + 90, hubY - 34, W / 2 + 70, hubY)
      ctx.stroke()

      // Pontos de conexão nos cartões de cima
      ctx.fillStyle = BRANCH_SOFT_COLORS[0].dot
      ctx.beginPath()
      ctx.arc(leftCenterX, topBottomY, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = BRANCH_SOFT_COLORS[1].dot
      ctx.beginPath()
      ctx.arc(rightCenterX, topBottomY, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      // Nó central lúdico com halo suave e ícone do tema
      ctx.font = 'bold 25px "Segoe UI", Arial, sans-serif'
      const centerLines = wrapTextLines(ctx, mapa.centro, 460)
      const centerH = Math.max(76, centerLines.length * 32 + 38)
      const textMaxW = Math.max(...centerLines.map((l) => ctx.measureText(l).width), 160)
      const centerW = Math.min(640, Math.max(380, textMaxW + 124))
      const centerX = (W - centerW) / 2

      // Halo suave atrás do centro
      drawRoundedRect(ctx, centerX - 10, hubY - 10, centerW + 20, centerH + 20, (centerH + 20) / 2)
      ctx.fillStyle = palette.softBg
      ctx.fill()
      ctx.strokeStyle = palette.softBorder
      ctx.lineWidth = 2.5
      ctx.stroke()

      drawRoundedRect(ctx, centerX, hubY, centerW, centerH, centerH / 2)
      ctx.fillStyle = palette.primary
      ctx.fill()

      // Ícone branco dentro de círculo translúcido à esquerda do texto central
      const iconCircleX = centerX + 44
      const iconCircleY = hubY + centerH / 2
      ctx.beginPath()
      ctx.arc(iconCircleX, iconCircleY, 22, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,255,255,0.2)'
      ctx.fill()
      drawVectorIcon(ctx, topicIcon, iconCircleX, iconCircleY, 22, '#ffffff')

      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      let cy = hubY + (centerH - centerLines.length * 32) / 2 + 24
      for (const line of centerLines) {
        ctx.fillText(line, centerX + 34 + (centerW - 34) / 2, cy)
        cy += 32
      }
      ctx.textAlign = 'left'

      const hubBottomY = hubY + centerH
      const nextRowY = hubBottomY + 62
      const rest = mapa.ramificacoes.slice(2)

      // Conectores orgânicos do centro para baixo
      ctx.save()
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      ctx.strokeStyle = BRANCH_SOFT_COLORS[2].dot
      ctx.beginPath()
      ctx.moveTo(W / 2 - 70, hubBottomY)
      ctx.bezierCurveTo(W / 2 - 90, hubBottomY + 34, leftCenterX, nextRowY - 38, leftCenterX, nextRowY)
      ctx.stroke()
      ctx.fillStyle = BRANCH_SOFT_COLORS[2].dot
      ctx.beginPath()
      ctx.arc(leftCenterX, nextRowY, 6, 0, Math.PI * 2)
      ctx.fill()

      if (rest.length > 1) {
        ctx.strokeStyle = BRANCH_SOFT_COLORS[3].dot
        ctx.beginPath()
        ctx.moveTo(W / 2 + 70, hubBottomY)
        ctx.bezierCurveTo(W / 2 + 90, hubBottomY + 34, rightCenterX, nextRowY - 38, rightCenterX, nextRowY)
        ctx.stroke()
        ctx.fillStyle = BRANCH_SOFT_COLORS[3].dot
        ctx.beginPath()
        ctx.arc(rightCenterX, nextRowY, 6, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()

      cursorY = nextRowY
      const restRows = Math.ceil(rest.length / 2)
      for (let r = 0; r < restRows; r += 1) {
        const pair = [rest[r * 2], rest[r * 2 + 1]]
        const rowH = Math.max(measureBranchHeight(pair[0]), measureBranchHeight(pair[1]))
        if (pair[0] && !pair[1] && r === 0) {
          drawBranchCard(pair[0], 2 + r * 2, leftX, cursorY, colW, rowH)
        } else {
          if (pair[0]) drawBranchCard(pair[0], 2 + r * 2, leftX, cursorY, colW, rowH)
          if (pair[1]) drawBranchCard(pair[1], 2 + r * 2 + 1, rightX, cursorY, colW, rowH)
        }
        cursorY += rowH + 28
      }
    } else {
      // 1 ou 2 ramificações: nó central acima + ramificações conectadas abaixo
      ctx.font = 'bold 25px "Segoe UI", Arial, sans-serif'
      const centerLines = wrapTextLines(ctx, mapa.centro, 460)
      const centerH = Math.max(76, centerLines.length * 32 + 38)
      const textMaxW = Math.max(...centerLines.map((l) => ctx.measureText(l).width), 160)
      const centerW = Math.min(640, Math.max(380, textMaxW + 124))
      const centerX = (W - centerW) / 2
      const hubY = cursorY

      drawRoundedRect(ctx, centerX - 10, hubY - 10, centerW + 20, centerH + 20, (centerH + 20) / 2)
      ctx.fillStyle = palette.softBg
      ctx.fill()
      ctx.strokeStyle = palette.softBorder
      ctx.lineWidth = 2.5
      ctx.stroke()

      drawRoundedRect(ctx, centerX, hubY, centerW, centerH, centerH / 2)
      ctx.fillStyle = palette.primary
      ctx.fill()

      const iconCircleX = centerX + 44
      const iconCircleY = hubY + centerH / 2
      ctx.beginPath()
      ctx.arc(iconCircleX, iconCircleY, 22, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,255,255,0.2)'
      ctx.fill()
      drawVectorIcon(ctx, topicIcon, iconCircleX, iconCircleY, 22, '#ffffff')

      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      let cy = hubY + (centerH - centerLines.length * 32) / 2 + 24
      for (const line of centerLines) {
        ctx.fillText(line, centerX + 34 + (centerW - 34) / 2, cy)
        cy += 32
      }
      ctx.textAlign = 'left'

      const hubBottomY = hubY + centerH
      cursorY = hubBottomY + 62
      const rowH = Math.max(
        measureBranchHeight(mapa.ramificacoes[0]),
        measureBranchHeight(mapa.ramificacoes[1]),
      )

      ctx.save()
      ctx.lineWidth = 4
      ctx.strokeStyle = BRANCH_SOFT_COLORS[0].dot
      if (mapa.ramificacoes.length === 1) {
        ctx.beginPath()
        ctx.moveTo(W / 2, hubBottomY)
        ctx.lineTo(W / 2, cursorY)
        ctx.stroke()
        drawBranchCard(mapa.ramificacoes[0], 0, (W - colW) / 2, cursorY, colW, rowH)
      } else {
        ctx.beginPath()
        ctx.moveTo(W / 2 - 70, hubBottomY)
        ctx.bezierCurveTo(W / 2 - 90, hubBottomY + 34, leftCenterX, cursorY - 38, leftCenterX, cursorY)
        ctx.stroke()
        ctx.strokeStyle = BRANCH_SOFT_COLORS[1].dot
        ctx.beginPath()
        ctx.moveTo(W / 2 + 70, hubBottomY)
        ctx.bezierCurveTo(W / 2 + 90, hubBottomY + 34, rightCenterX, cursorY - 38, rightCenterX, cursorY)
        ctx.stroke()
        if (mapa.ramificacoes[0]) drawBranchCard(mapa.ramificacoes[0], 0, leftX, cursorY, colW, rowH)
        if (mapa.ramificacoes[1]) drawBranchCard(mapa.ramificacoes[1], 1, rightX, cursorY, colW, rowH)
      }
      ctx.restore()
    }
  } else if (folha) {
    // Título e subtítulo
    ctx.fillStyle = palette.primaryDark
    ctx.font = 'bold 36px "Segoe UI", Arial, sans-serif'
    for (const line of wrapTextLines(ctx, folha.titulo, contentW)) {
      ctx.fillText(line, PAD, cursorY)
      cursorY += 44
    }

    if (folha.subtitulo_acolhedor) {
      ctx.fillStyle = '#475569'
      ctx.font = '20px "Segoe UI", Arial, sans-serif'
      for (const line of wrapTextLines(ctx, folha.subtitulo_acolhedor, contentW)) {
        ctx.fillText(line, PAD, cursorY)
        cursorY += 28
      }
    }

    // Caixa de instrução simples
    cursorY += 16
    ctx.font = '21px "Segoe UI", Arial, sans-serif'
    const instrLines = wrapTextLines(ctx, folha.instrucao_simples, contentW - 56)
    const instrH = instrLines.length * 30 + 68
    drawRoundedRect(ctx, PAD, cursorY, contentW, instrH, 20)
    ctx.fillStyle = palette.softBg
    ctx.fill()
    ctx.strokeStyle = palette.softBorder
    ctx.lineWidth = 2.5
    ctx.stroke()

    ctx.fillStyle = palette.primary
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif'
    ctx.fillText('COMO FAZER', PAD + 28, cursorY + 34)

    ctx.fillStyle = '#0f172a'
    ctx.font = '21px "Segoe UI", Arial, sans-serif'
    let iy = cursorY + 66
    for (const line of instrLines) {
      ctx.fillText(line, PAD + 28, iy)
      iy += 30
    }
    cursorY += instrH + 24

    // Passos práticos
    if (folha.passos_praticos.length > 0) {
      ctx.font = '20px "Segoe UI", Arial, sans-serif'
      let stepsH = 66
      for (const p of folha.passos_praticos) {
        stepsH += Math.max(1, wrapTextLines(ctx, p, contentW - 84).length) * 28 + 14
      }
      drawRoundedRect(ctx, PAD, cursorY, contentW, stepsH, 20)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 2
      ctx.stroke()

      ctx.fillStyle = '#334155'
      ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif'
      ctx.fillText('PASSO A PASSO', PAD + 28, cursorY + 34)

      let sy = cursorY + 68
      folha.passos_praticos.forEach((step, idx) => {
        ctx.fillStyle = palette.primary
        ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif'
        ctx.fillText(`${idx + 1}.`, PAD + 28, sy)
        ctx.fillStyle = '#1e293b'
        ctx.font = '20px "Segoe UI", Arial, sans-serif'
        for (const line of wrapTextLines(ctx, step, contentW - 84)) {
          ctx.fillText(line, PAD + 58, sy)
          sy += 28
        }
        sy += 12
      })
      cursorY += stepsH + 24
    }

    // Checklist dos dias da semana
    const checkH = 148
    drawRoundedRect(ctx, PAD, cursorY, contentW, checkH, 20)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.strokeStyle = palette.softBorder
    ctx.lineWidth = 2.5
    ctx.stroke()

    ctx.fillStyle = palette.primaryDark
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif'
    ctx.fillText('MARQUE OS DIAS QUE VOCÊ PRATICOU', PAD + 28, cursorY + 34)

    const days = folha.dias_checklist
    const gap = 14
    const boxW = (contentW - 56 - gap * (days.length - 1)) / Math.max(1, days.length)
    days.forEach((dia, idx) => {
      const bx = PAD + 28 + idx * (boxW + gap)
      const by = cursorY + 52
      drawRoundedRect(ctx, bx, by, boxW, 76, 14)
      ctx.fillStyle = '#f8fafc'
      ctx.fill()
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 1.5
      ctx.stroke()

      ctx.fillStyle = '#334155'
      ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(dia, bx + boxW / 2, by + 26)

      ctx.beginPath()
      ctx.arc(bx + boxW / 2, by + 53, 14, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.strokeStyle = palette.primary
      ctx.lineWidth = 2.5
      ctx.stroke()
    })
    ctx.textAlign = 'left'
    cursorY += checkH + 24

    // Espaço para anotar como foi
    let refH = 74
    ctx.font = 'bold 19px "Segoe UI", Arial, sans-serif'
    for (const q of folha.perguntas_como_foi) {
      refH += wrapTextLines(ctx, q, contentW - 56).length * 28 + 90
    }
    drawRoundedRect(ctx, PAD, cursorY, contentW, refH, 20)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = '#0f172a'
    ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif'
    ctx.fillText(folha.espaco_reflexao_titulo, PAD + 28, cursorY + 38)

    let ry = cursorY + 76
    for (const q of folha.perguntas_como_foi) {
      ctx.fillStyle = '#334155'
      ctx.font = 'bold 19px "Segoe UI", Arial, sans-serif'
      for (const line of wrapTextLines(ctx, q, contentW - 56)) {
        ctx.fillText(line, PAD + 28, ry)
        ry += 28
      }
      ctx.strokeStyle = '#94a3b8'
      ctx.lineWidth = 1.5
      ctx.setLineDash([6, 6])
      for (let ln = 0; ln < 2; ln += 1) {
        ry += 30
        ctx.beginPath()
        ctx.moveTo(PAD + 28, ry)
        ctx.lineTo(W - PAD - 28, ry)
        ctx.stroke()
      }
      ctx.setLineDash([])
      ry += 28
    }
    cursorY += refH + 24

    if (folha.frase_incentivo) {
      ctx.font = 'italic 20px "Segoe UI", Arial, sans-serif'
      const incLines = wrapTextLines(ctx, `"${folha.frase_incentivo}"`, contentW - 60)
      const incH = incLines.length * 28 + 38
      drawRoundedRect(ctx, PAD, cursorY, contentW, incH, 14)
      ctx.fillStyle = palette.softBg
      ctx.fill()
      ctx.fillStyle = palette.primary
      ctx.fillRect(PAD, cursorY, 8, incH)
      ctx.fillStyle = palette.primaryDark
      let qy = cursorY + 36
      for (const line of incLines) {
        ctx.fillText(line, PAD + 28, qy)
        qy += 28
      }
    }
  }

  // Rodapé obrigatório discreto + marca GimPsique
  const footerY = H - 56
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(PAD, footerY - 24)
  ctx.lineTo(W - PAD, footerY - 24)
  ctx.stroke()

  ctx.fillStyle = '#64748b'
  ctx.font = '16px "Segoe UI", Arial, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(MATERIAL_DISCLAIMER_FOOTER, PAD, footerY + 4)

  ctx.fillStyle = '#94a3b8'
  ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('Gerado pelo GimPsique', W - PAD, footerY + 4)
  ctx.textAlign = 'left'

  const fileBase =
    tipo === 'mapa_mental'
      ? `mapa-mental-${sanitizeFileSlug(mapa?.titulo ?? 'paciente')}`
      : `folha-exercicio-${sanitizeFileSlug(folha?.titulo ?? 'paciente')}`

  return { canvas, fileBase }
}

/**
 * Gera e baixa imagem PNG em alta resolução (1200px) pronta para enviar no WhatsApp ou imprimir.
 */
export async function downloadMaterialPacientePng(params: MaterialRenderParams): Promise<boolean> {
  const rendered = await renderMaterialToCanvas(params)
  if (!rendered) return false
  const dataUrl = rendered.canvas.toDataURL('image/png')
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = `${rendered.fileBase}.png`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  return true
}

function buildSinglePageA4PdfFromJpeg(
  jpegBytes: Uint8Array,
  imgWidth: number,
  imgHeight: number,
): Blob {
  // Página A4 em pontos (595.28 x 841.89) com margens confortáveis
  const pageW = 595.28
  const pageH = 841.89
  const margin = 20
  const maxW = pageW - margin * 2
  const maxH = pageH - margin * 2
  const scale = Math.min(maxW / imgWidth, maxH / imgHeight)
  const drawW = +(imgWidth * scale).toFixed(2)
  const drawH = +(imgHeight * scale).toFixed(2)
  const drawX = +((pageW - drawW) / 2).toFixed(2)
  const drawY = +(pageH - margin - drawH).toFixed(2)

  const encoder = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = [0]
  let cursor = 0

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s)
    parts.push(bytes)
    cursor += bytes.length
  }
  const pushBytes = (b: Uint8Array) => {
    parts.push(b)
    cursor += b.length
  }

  pushStr('%PDF-1.4\n%\u00FF\u00FF\u00FF\u00FF\n')

  // 1: Catalog
  offsets.push(cursor)
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')

  // 2: Pages
  offsets.push(cursor)
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')

  // 3: Page
  offsets.push(cursor)
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  )

  // 4: Image XObject (JPEG /DCTDecode)
  offsets.push(cursor)
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  )
  pushBytes(jpegBytes)
  pushStr('\nendstream\nendobj\n')

  // 5: Page Content Stream
  const contentStream = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`
  const contentBytes = encoder.encode(contentStream)
  offsets.push(cursor)
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`)
  pushBytes(contentBytes)
  pushStr('endstream\nendobj\n')

  // xref table
  const xrefPos = cursor
  pushStr(`xref\n0 ${offsets.length}\n`)
  pushStr('0000000000 65535 f \n')
  for (let i = 1; i < offsets.length; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`)

  const totalLen = parts.reduce((acc, p) => acc + p.length, 0)
  const merged = new Uint8Array(totalLen)
  let pos = 0
  for (const p of parts) {
    merged.set(p, pos)
    pos += p.length
  }
  return new Blob([merged], { type: 'application/pdf' })
}

/**
 * Gera e baixa diretamente o arquivo .pdf em A4 (sem depender de janela de impressão/popup).
 */
export async function downloadMaterialPacientePdf(params: MaterialRenderParams): Promise<boolean> {
  const rendered = await renderMaterialToCanvas(params)
  if (!rendered) return false

  const jpegBlob = await new Promise<Blob | null>((resolve) =>
    rendered.canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.94),
  )
  if (!jpegBlob) return false

  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer())
  const pdfBlob = buildSinglePageA4PdfFromJpeg(
    jpegBytes,
    rendered.canvas.width,
    rendered.canvas.height,
  )

  const url = URL.createObjectURL(pdfBlob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${rendered.fileBase}.pdf`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
  return true
}
