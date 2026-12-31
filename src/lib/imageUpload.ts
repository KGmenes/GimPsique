import { validarArquivoUploadServidor } from '@/lib/accountSecurity'

export const MAX_IMAGE_UPLOAD_BYTES = 2 * 1024 * 1024 // 2 MB

const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg']

function hasMagicPrefix(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false
  }
  return true
}

/**
 * Valida extensão, MIME, tamanho e assinatura binária (magic bytes) de PNG/JPG.
 * Rejeita SVG, GIF, WebP ou arquivos renomeados com mensagem clara.
 */
export async function validatePngOrJpgFile(file: File): Promise<'png' | 'jpeg'> {
  if (!file) {
    throw new Error('Nenhum arquivo de imagem foi selecionado.')
  }

  if (file.size === 0) {
    throw new Error('O arquivo selecionado está vazio.')
  }

  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error('A imagem excede o limite de 2 MB. Escolha um arquivo menor.')
  }

  const lowerName = file.name.trim().toLowerCase()
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))
  if (!hasValidExt) {
    throw new Error('Formato não suportado. Envie apenas imagens PNG ou JPG.')
  }

  const mime = (file.type || '').toLowerCase()
  if (mime && mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/jpg') {
    throw new Error('Tipo de arquivo inválido. Envie apenas imagens PNG ou JPG.')
  }

  const headBuf = await file.slice(0, 12).arrayBuffer()
  const bytes = new Uint8Array(headBuf)

  const isPng = hasMagicPrefix(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const isJpeg = hasMagicPrefix(bytes, [0xff, 0xd8, 0xff])

  if (!isPng && !isJpeg) {
    throw new Error(
      'Este arquivo não parece ser uma imagem PNG ou JPG válida. Verifique o arquivo escolhido.',
    )
  }

  return isPng ? 'png' : 'jpeg'
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Não foi possível decodificar a imagem selecionada.'))
    }
    img.src = objectUrl
  })
}

/**
 * Recorta em quadrado centralizado e redimensiona para 256x256 (ideal para logo ou foto do psicólogo).
 * Preserva transparência quando o arquivo original é PNG.
 */
export async function processSquareImageUpload(
  file: File,
  options?: { size?: number; preserveTransparency?: boolean; kind?: 'logo' | 'foto' },
): Promise<string> {
  const kind = await validatePngOrJpgFile(file)
  await validarArquivoUploadServidor(file, options?.kind ?? 'logo')
  const img = await loadImageElement(file)
  const size = options?.size ?? 256
  const keepPng = kind === 'png' && (options?.preserveTransparency ?? true)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem neste navegador.')
  }

  const srcWidth = img.naturalWidth || img.width
  const srcHeight = img.naturalHeight || img.height
  if (srcWidth < 16 || srcHeight < 16) {
    throw new Error('A imagem é muito pequena. Envie uma imagem com pelo menos 64x64 pixels.')
  }

  if (!keepPng) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, size, size)
  }

  const side = Math.min(srcWidth, srcHeight)
  const sx = Math.floor((srcWidth - side) / 2)
  const sy = Math.floor((srcHeight - side) / 2)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)

  const dataUrl = keepPng
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', 0.88)

  if (dataUrl.length > 380_000) {
    // Fallback para JPEG otimizado se PNG ficar muito pesado
    return canvas.toDataURL('image/jpeg', 0.85)
  }

  return dataUrl
}

/**
 * Redimensiona a assinatura digitalizada mantendo proporção e transparência (máx. 560x180).
 */
export async function processSignatureImageUpload(file: File): Promise<string> {
  const kind = await validatePngOrJpgFile(file)
  await validarArquivoUploadServidor(file, 'assinatura')
  const img = await loadImageElement(file)

  const srcWidth = img.naturalWidth || img.width
  const srcHeight = img.naturalHeight || img.height
  if (srcWidth < 20 || srcHeight < 10) {
    throw new Error('A imagem da assinatura é muito pequena. Envie um arquivo mais nítido.')
  }

  const maxW = 560
  const maxH = 180
  const scale = Math.min(1, maxW / srcWidth, maxH / srcHeight)
  const targetW = Math.max(1, Math.round(srcWidth * scale))
  const targetH = Math.max(1, Math.round(srcHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem da assinatura neste navegador.')
  }

  if (kind !== 'png') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, targetW, targetH)
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, targetW, targetH)

  const pngUrl = canvas.toDataURL('image/png')
  if (pngUrl.length <= 320_000) {
    return pngUrl
  }
  return canvas.toDataURL('image/jpeg', 0.88)
}
