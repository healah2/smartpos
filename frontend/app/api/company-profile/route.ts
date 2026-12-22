import { NextRequest, NextResponse } from 'next/server';
import { djangoApiUrl } from '@/lib/django-api';

async function forwardProfileRequest(request: NextRequest, method: 'GET' | 'POST') {
  const authorization = request.headers.get('authorization');
  if (!authorization) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const body = method === 'POST' ? await request.formData() : undefined;
    const response = await fetch(djangoApiUrl('/api/company-profile/'), {
      method,
      headers: { Authorization: authorization },
      body,
      cache: 'no-store',
    });
    const data: unknown = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('Django company profile request failed:', error);
    return NextResponse.json(
      { error: 'Company profile service is unavailable. Please try again.' },
      { status: 502 },
    );
  }
}

export function GET(request: NextRequest) {
  return forwardProfileRequest(request, 'GET');
}

export function POST(request: NextRequest) {
  return forwardProfileRequest(request, 'POST');
}
