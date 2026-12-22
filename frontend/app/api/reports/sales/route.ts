import { NextRequest } from 'next/server';
import { forwardToDjango } from '@/lib/django-proxy';

export function GET(request: NextRequest) {
  const period = request.nextUrl.searchParams.get('period') || 'daily';
  return forwardToDjango(
    request,
    `/api/reports/sales/?period=${encodeURIComponent(period)}`,
    'GET',
  );
}
