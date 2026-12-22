import { NextRequest } from 'next/server';
import { forwardToDjango } from '@/lib/django-proxy';

export function GET(request: NextRequest) {
  return forwardToDjango(request, '/api/categories/', 'GET');
}

export function POST(request: NextRequest) {
  return forwardToDjango(request, '/api/categories/', 'POST');
}
