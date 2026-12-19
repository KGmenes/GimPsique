import { useEffect } from 'react'
import { SITE_CONFIG } from '@/config/siteConfig'

export interface PageSeoConfig {
  title: string
  description: string
  /** Caminho canônico começando com "/" (ex.: "/" ou "/agenda-para-psicologos") */
  canonicalPath: string
  robots?: 'index, follow' | 'noindex, nofollow'
  ogType?: 'website' | 'article'
  jsonLd?: Record<string, unknown> | null
}

const DEFAULT_OG_IMAGE = `${SITE_CONFIG.siteUrl}/brand/og-share.png`

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v)
    }
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

/**
 * Atualiza título, meta tags, canonical, robots, Open Graph e JSON-LD conforme a rota atual.
 * Mantém domínio único em https://www.gimpsique.com.br e garante noindex em áreas privadas.
 */
export function usePageSeo(config: PageSeoConfig) {
  const {
    title,
    description,
    canonicalPath,
    robots = 'index, follow',
    ogType = 'website',
    jsonLd = null,
  } = config

  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : null

  useEffect(() => {
    if (typeof document === 'undefined') return

    const normalizedPath = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`
    const canonicalUrl = `${SITE_CONFIG.siteUrl}${normalizedPath}`

    document.title = title
    upsertMeta('meta[name="description"]', { name: 'description' }, description)
    upsertMeta('meta[name="robots"]', { name: 'robots' }, robots)
    upsertCanonical(canonicalUrl)

    upsertMeta('meta[property="og:type"]', { property: 'og:type' }, ogType)
    upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl)
    upsertMeta('meta[property="og:title"]', { property: 'og:title' }, title)
    upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description)
    upsertMeta('meta[property="og:image"]', { property: 'og:image' }, DEFAULT_OG_IMAGE)

    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title)
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description)
    upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, DEFAULT_OG_IMAGE)

    // Remove eventual script dinâmico anterior da rota
    document.head
      .querySelectorAll('script[type="application/ld+json"][data-gp-seo-route="true"]')
      .forEach((node) => node.remove())

    if (jsonLdSerialized) {
      const script = document.createElement('script')
      script.type = 'application/ld+json'
      script.setAttribute('data-gp-seo-route', 'true')
      script.textContent = jsonLdSerialized
      document.head.appendChild(script)
    }

    return () => {
      document.head
        .querySelectorAll('script[type="application/ld+json"][data-gp-seo-route="true"]')
        .forEach((node) => node.remove())
    }
  }, [title, description, canonicalPath, robots, ogType, jsonLdSerialized])
}
