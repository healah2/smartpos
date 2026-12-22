import { NextRequest } from 'next/server';
import { forwardToDjango } from '@/lib/django-proxy';

export function GET(request: NextRequest) {
  const batch = request.nextUrl.searchParams.get('batch')?.trim();
  const path = batch
    ? `/api/products/stock/?batch=${encodeURIComponent(batch)}`
    : '/api/products/stock/';
  return forwardToDjango(request, path, 'GET');
}

export function POST(request: NextRequest) {
  return forwardToDjango(request, '/api/products/stock/', 'POST');
}
