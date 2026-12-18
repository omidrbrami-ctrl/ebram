import { useEffect } from 'react';

interface SeoHeadProps {
  title: string;
  description?: string;
  jsonLd?: Record<string, unknown>;
}

function upsertMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function SeoHead({ title, description, jsonLd }: SeoHeadProps) {
  useEffect(() => {
    const fullTitle = title.includes('Arsenal') || title.includes('آرسنال') ? title : `${title} — Arsenal`;
    document.title = fullTitle;
    const desc =
      description ||
      'Modern Arsenal apparel and footwear flagship — matchday jerseys, leather runners, football boots, outerwear, and heavyweight streetwear.';
    upsertMeta('meta[name="description"]', 'name', 'description', desc);
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', desc);
    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle);
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', desc);

    const canonicalUrl = window.location.origin + window.location.pathname;
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalUrl;
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);

    const scriptId = 'arsenal-jsonld';
    const existing = document.getElementById(scriptId);
    if (jsonLd) {
      const script = existing instanceof HTMLScriptElement ? existing : document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
      if (!existing) document.head.appendChild(script);
    } else if (existing) {
      existing.remove();
    }
  }, [title, description, jsonLd]);

  return null;
}
