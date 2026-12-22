import { NextRequest, NextResponse } from 'next/server';
import { djangoApiUrl } from '@/lib/django-api';

type BackendMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export async function forwardToDjango(
  request: NextRequest,
  path: string,
  method: BackendMethod,
) {
  const authorization = request.headers.get('authorization');
  if (!authorization) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: BodyInit | undefined;
  let contentType: string | null = null;
  if (method === 'POST' || method === 'PUT') {
    try {
      contentType = request.headers.get('content-type');
      if (contentType?.includes('multipart/form-data')) {
        body = await request.formData();
      } else {
        body = JSON.stringify(await request.json());
      }
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
    }
  }

  try {
    const response = await fetch(djangoApiUrl(path), {
      method,
      headers: {
        Authorization: authorization,
        ...(body !== undefined && !contentType?.includes('multipart/form-data')
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
      body,
      cache: 'no-store',
    });
    const data: unknown = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error(`Django request failed for ${path}:`, error);
    return NextResponse.json(
      { error: 'The POS service is unavailable. Please try again.' },
      { status: 502 },
    );
  }
}
