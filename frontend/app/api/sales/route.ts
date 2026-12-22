import { NextRequest } from 'next/server';
import { forwardToDjango } from '@/lib/django-proxy';

export function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.toString();
  return forwardToDjango(request, `/api/sales/${query ? `?${query}` : ''}`, 'GET');
}

export function POST(request: NextRequest) {
  return forwardToDjango(request, '/api/sales/', 'POST');
}
