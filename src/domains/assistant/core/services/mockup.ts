export const mockupPolicy = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";

export const mockupTokens = {
  background: 'paper',
  foreground: 'ink',
  card: 'paper',
  'card-foreground': 'ink',
  border: 'rule',
  muted: 'wash',
  'muted-foreground': 'muted',
  primary: 'pine',
  'primary-foreground': 'paper',
  accent: 'amber',
  success: 'pine',
  warning: 'amber',
  destructive: 'red',
  info: 'pine',
} as const;

export type SiteLook = { read: (name: string) => string; font: string };

const safeColor = /^(?:#[0-9a-f]{3,8}|[a-z]+|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([\w\s.,%/+-]*\))$/i;
const safeFont = /^[\w\s"',.-]+$/;

export function mockupHead({ read, font }: SiteLook) {
  const tokens = Object.entries(mockupTokens).flatMap(([token, site]) => {
    const value = read(site).trim();
    return value && safeColor.test(value) ? ['--' + token + ':' + value] : [];
  });
  const family = font.trim() && safeFont.test(font) ? 'font-family:' + font.trim() + ';' : '';
  return '<!doctype html>'
    + '<meta http-equiv="Content-Security-Policy" content="' + mockupPolicy + '">'
    + '<style>@layer site{:root{' + [...tokens, 'color-scheme:light'].join(';') + '}'
    + 'html{background:var(--background);color:var(--foreground);' + family + '}}</style>';
}

const dropped = 'base, link, meta[http-equiv], iframe, frame, frameset, object, embed';
const leaving = new Set(['action', 'formaction', 'ping']);

export function withoutNavigation(page: Document) {
  for (const element of page.querySelectorAll(dropped)) element.remove();
  for (const element of page.querySelectorAll('*')) {
    for (const { name, value } of [...element.attributes]) {
      const link = name === 'href' || name === 'xlink:href';
      if (leaving.has(name) || (link && !value.trim().startsWith('#'))) element.removeAttribute(name);
    }
  }
  return page;
}

export function mockupDocument(html: string, look: SiteLook) {
  return mockupHead(look) + html;
}
