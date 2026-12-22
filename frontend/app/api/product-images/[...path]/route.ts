import { NextRequest, NextResponse } from 'next/server';
import { djangoApiUrl } from '@/lib/django-api';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  if (
    path.length !== 2 ||
    path[0] !== 'products' ||
    !/^[\w-]+\.(?:jpe?g|png|webp)$/i.test(path[1])
  ) {
    return NextResponse.json({ error: 'Product image not found.' }, { status: 404 });
  }

  try {
    const imageResponse = await fetch(
      djangoApiUrl(`/api/product-images/${encodeURIComponent(path[1])}`),
      { cache: 'force-cache' },
    );
    if (!imageResponse.ok || !imageResponse.body) {
      return NextResponse.json({ error: 'Product image not found.' }, { status: 404 });
    }
    return new NextResponse(imageResponse.body, {
      status: 200,
      headers: {
        'Content-Type': imageResponse.headers.get('content-type') || 'application/octet-stream',
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Product image service is unavailable.' }, { status: 502 });
  }
}
