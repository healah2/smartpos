import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { djangoApiUrl } from '@/lib/django-api';
import { generateToken } from '@/lib/auth';

const credentialsSchema = z.object({
  serviceNumber: z.string().trim().min(1, 'Email address is required.'),
  password: z.string().min(1, 'Password is required.'),
});

const occupationSchema = z.enum(['MANAGER', 'STOCKKEEPER', 'CASHIER']);

const adminUserSchema = z.object({
    id: z.string(),
    email: z.string().email(),
    serviceNumber: z.string(),
    role: z.literal('ADMIN'),
    accountType: z.literal('admin'),
    firstName: z.string(),
    lastName: z.string(),
    rank: z.string(),
    phoneNumber: z.string(),
    stationId: z.string().nullable(),
    countyId: z.string().nullable(),
    isActive: z.boolean(),
    lastLogin: z.null(),
    createdAt: z.null(),
    updatedAt: z.null(),
    station: z.null(),
    county: z.null(),
});

const staffUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  serviceNumber: z.string(),
  role: occupationSchema,
  accountType: z.literal('staff'),
  occupation: occupationSchema,
  firstName: z.string(),
  lastName: z.string(),
  rank: z.string(),
  phoneNumber: z.string(),
  storeId: z.number().nullable(),
  storeName: z.string().nullable(),
  isActive: z.boolean(),
  lastLogin: z.null(),
  createdAt: z.null(),
  updatedAt: z.null(),
  stationId: z.null(),
  countyId: z.null(),
  station: z.null(),
  county: z.null(),
});

const djangoLoginSchema = z.object({
  user: z.discriminatedUnion('accountType', [adminUserSchema, staffUserSchema]),
});

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const validation = credentialsSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error.issues[0]?.message || 'Invalid login details.' },
      { status: 400 },
    );
  }

  let response: Response;
  let data: unknown;

  try {
    response = await fetch(djangoApiUrl('/api/accounts/login/'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: validation.data.serviceNumber,
        password: validation.data.password,
      }),
      cache: 'no-store',
    });
    data = await response.json();
  } catch (error) {
    console.error('Django login request failed:', error);
    return NextResponse.json(
      { error: 'Login service is unavailable. Please try again.' },
      { status: 502 },
    );
  }

  if (!response.ok) {
    const errorResponse = z.object({ error: z.string().optional() }).safeParse(data);
    return NextResponse.json(
      {
        error: errorResponse.success
          ? errorResponse.data.error || 'Login failed.'
          : 'Login failed.',
      },
      { status: response.status },
    );
  }

  const loginResult = djangoLoginSchema.safeParse(data);
  if (!loginResult.success) {
    console.error('Django login returned an invalid response:', loginResult.error);
    return NextResponse.json(
      { error: 'Login service returned an invalid response.' },
      { status: 502 },
    );
  }

  const user = loginResult.data.user;
  const token = generateToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    serviceNumber: user.serviceNumber,
    accountType: user.accountType,
    ...(user.accountType === 'staff'
      ? { occupation: user.occupation, storeId: user.storeId }
      : {}),
    stationId: user.stationId || undefined,
    countyId: user.countyId || undefined,
  });

  return NextResponse.json({ token, user });
}
