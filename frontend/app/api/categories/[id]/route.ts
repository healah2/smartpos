import { NextRequest } from 'next/server';
import { forwardToDjango } from '@/lib/django-proxy';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function forward(request: NextRequest, context: RouteContext, method: 'PUT' | 'DELETE') {
  const { id } = await context.params;
  return forwardToDjango(request, `/api/categories/${encodeURIComponent(id)}/`, method);
}

export function PUT(request: NextRequest, context: RouteContext) {
  return forward(request, context, 'PUT');
}

export function DELETE(request: NextRequest, context: RouteContext) {
  return forward(request, context, 'DELETE');
}
