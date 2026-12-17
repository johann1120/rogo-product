export const accessSignOut = '/cdn-cgi/access/logout';

export function signOutLink(incoming: Headers): string | null {
  return incoming.get('cf-access-jwt-assertion')?.trim() ? accessSignOut : null;
}

export function initialsOf(name: string) {
  const words = name.trim().split('@')[0]!.split(/[\s._-]+/).filter(Boolean);
  const letters = (words.length > 1 ? [words[0], words.at(-1)] : words).map(word => word![0]!.toUpperCase());
  return letters.join('') || '?';
}
