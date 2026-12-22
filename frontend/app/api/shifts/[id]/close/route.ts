import { NextRequest } from 'next/server';
import { forwardToDjango } from '@/lib/django-proxy';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return forwardToDjango(request, `/api/shifts/${encodeURIComponent(id)}/close/`, 'POST');
}
