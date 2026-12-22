import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { djangoApiUrl } from '@/lib/django-api';

const registrationSchema = z.object({
  fullName: z.string().trim().min(3, 'Enter the administrator full name.'),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const validation = registrationSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error.issues[0]?.message || 'Invalid registration details.' },
      { status: 400 },
    );
  }

  try {
    const response = await fetch(djangoApiUrl('/api/accounts/register/'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validation.data),
      cache: 'no-store',
    });
    const data: unknown = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('Django registration request failed:', error);
    return NextResponse.json(
      { error: 'Registration service is unavailable. Please try again.' },
      { status: 502 },
    );
  }
}
