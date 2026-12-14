export type EtapaRotinaIconId =
  | 'acordar'
  | 'escovar_dentes'
  | 'tomar_cafe'
  | 'vestir_roupa'
  | 'pegar_mochila'
  | 'guardar_brinquedos'
  | 'tomar_banho'
  | 'colocar_pijama'
  | 'deitar_dormir'
  | 'escolher_caderno'
  | 'guardar_estojo'
  | 'colocar_lanche'
  | 'fechar_mochila'

export interface EtapaRotina {
  id: string
  icone: EtapaRotinaIconId
  titulo: string
  dicaOrdem: string
}

export interface FaseRotina {
  id: string
  titulo: string
  historia: string
  /** Etapas na ordem esperada (modo fácil usa as primeiras 2–3 etapas ou lista dedicada) */
  etapasFacil: EtapaRotina[]
  /** Etapas na ordem esperada no modo normal (sequência completa) */
  etapasNormal: EtapaRotina[]
}

const ETAPA_ACORDAR: EtapaRotina = {
  id: 'acordar',
  icone: 'acordar',
  titulo: 'Acordar e levantar',
  dicaOrdem: 'Tudo começa quando o sol nasce e a gente levanta da cama.',
}

const ETAPA_ESCOVAR: EtapaRotina = {
  id: 'escovar_dentes',
  icone: 'escovar_dentes',
  titulo: 'Escovar os dentes',
  dicaOrdem: 'Escovar os dentes deixa a boca fresquinha e limpa.',
}

const ETAPA_CAFE: EtapaRotina = {
  id: 'tomar_cafe',
  icone: 'tomar_cafe',
  titulo: 'Tomar café da manhã',
  dicaOrdem: 'O café da manhã dá energia antes de sair de casa.',
}

const ETAPA_ROUPA: EtapaRotina = {
  id: 'vestir_roupa',
  icone: 'vestir_roupa',
  titulo: 'Vestir a roupa',
  dicaOrdem: 'Antes de pegar a mochila e sair, vestimos a roupa do dia.',
}

const ETAPA_MOCHILA: EtapaRotina = {
  id: 'pegar_mochila',
  icone: 'pegar_mochila',
  titulo: 'Pegar a mochila',
  dicaOrdem: 'A mochila é o último passo, bem na hora de sair.',
}

const ETAPA_GUARDAR_BRINQUEDOS: EtapaRotina = {
  id: 'guardar_brinquedos',
  icone: 'guardar_brinquedos',
  titulo: 'Guardar os brinquedos',
  dicaOrdem: 'Primeiro a gente guarda os brinquedos para encerrar a brincadeira.',
}

const ETAPA_BANHO: EtapaRotina = {
  id: 'tomar_banho',
  icone: 'tomar_banho',
  titulo: 'Tomar um banho morno',
  dicaOrdem: 'O banho quentinho vem antes de colocar o pijama.',
}

const ETAPA_PIJAMA: EtapaRotina = {
  id: 'colocar_pijama',
  icone: 'colocar_pijama',
  titulo: 'Colocar o pijama',
  dicaOrdem: 'Depois do banho, colocamos um pijama confortável.',
}

const ETAPA_ESCOVAR_NOITE: EtapaRotina = {
  id: 'escovar_dentes_noite',
  icone: 'escovar_dentes',
  titulo: 'Escovar os dentes',
  dicaOrdem: 'Escovamos os dentes antes de deitar na cama.',
}

const ETAPA_DEITAR: EtapaRotina = {
  id: 'deitar_dormir',
  icone: 'deitar_dormir',
  titulo: 'Deitar para dormir',
  dicaOrdem: 'Por último, deitamos na cama para descansar.',
}

const ETAPA_CADERNO: EtapaRotina = {
  id: 'escolher_caderno',
  icone: 'escolher_caderno',
  titulo: 'Separar o caderno',
  dicaOrdem: 'Primeiro separamos o caderno que vamos usar.',
}

const ETAPA_ESTOJO: EtapaRotina = {
  id: 'guardar_estojo',
  icone: 'guardar_estojo',
  titulo: 'Colocar o estojo',
  dicaOrdem: 'Depois do caderno, colocamos o estojo com lápis.',
}

const ETAPA_LANCHE: EtapaRotina = {
  id: 'colocar_lanche',
  icone: 'colocar_lanche',
  titulo: 'Guardar o lanche',
  dicaOrdem: 'Com o material dentro, colocamos o lanche com cuidado.',
}

const ETAPA_FECHAR_MOCHILA: EtapaRotina = {
  id: 'fechar_mochila',
  icone: 'fechar_mochila',
  titulo: 'Fechar a mochila',
  dicaOrdem: 'Por último, fechamos o zíper para nada cair.',
}

export const FASES_MINHA_ROTINA: FaseRotina[] = [
  {
    id: 'manha_inicio',
    titulo: 'Começando a manhã',
    historia: 'O dia amanheceu! Vamos organizar os primeiros passos da manhã.',
    etapasFacil: [ETAPA_ACORDAR, ETAPA_ESCOVAR],
    etapasNormal: [ETAPA_ACORDAR, ETAPA_ESCOVAR, ETAPA_CAFE, ETAPA_MOCHILA],
  },
  {
    id: 'preparar_mochila',
    titulo: 'Preparando a mochila',
    historia: 'Hora de arrumar a mochila com calma para não esquecer nada.',
    etapasFacil: [ETAPA_CADERNO, ETAPA_LANCHE, ETAPA_FECHAR_MOCHILA],
    etapasNormal: [ETAPA_CADERNO, ETAPA_ESTOJO, ETAPA_LANCHE, ETAPA_FECHAR_MOCHILA],
  },
  {
    id: 'manha_completa',
    titulo: 'Manhã até sair de casa',
    historia: 'Agora vamos montar a sequência da manhã até a hora de pegar a mochila.',
    etapasFacil: [ETAPA_ACORDAR, ETAPA_CAFE, ETAPA_MOCHILA],
    etapasNormal: [ETAPA_ACORDAR, ETAPA_ESCOVAR, ETAPA_CAFE, ETAPA_ROUPA, ETAPA_MOCHILA],
  },
  {
    id: 'hora_de_dormir',
    titulo: 'Hora de dormir',
    historia: 'A noite chegou! Vamos colocar em ordem os passos até deitar na cama.',
    etapasFacil: [ETAPA_BANHO, ETAPA_PIJAMA, ETAPA_DEITAR],
    etapasNormal: [
      ETAPA_GUARDAR_BRINQUEDOS,
      ETAPA_BANHO,
      ETAPA_PIJAMA,
      ETAPA_ESCOVAR_NOITE,
      ETAPA_DEITAR,
    ],
  },
]
