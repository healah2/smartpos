import { NextResponse } from 'next/server';
import { djangoApiUrl } from '@/lib/django-api';

export async function GET() {
  try {
    const response = await fetch(djangoApiUrl('/api/company-profile/logo/'), {
      cache: 'no-store',
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: 'Company logo not found.' },
        { status: response.status },
      );
    }

    return new NextResponse(response.body, {
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/octet-stream',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Django company logo request failed:', error);
    return NextResponse.json(
      { error: 'Company logo service is unavailable.' },
      { status: 502 },
    );
  }
}
