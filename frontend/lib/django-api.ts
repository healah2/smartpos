const DJANGO_API_URL = process.env.DJANGO_API_URL || 'http://127.0.0.1:9000';

export function djangoApiUrl(path: string): string {
  return `${DJANGO_API_URL.replace(/\/+$/, '')}${path}`;
}
