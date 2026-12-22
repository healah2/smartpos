import type { UserWithRelations, POSOccupation } from '@/types';

const occupations: POSOccupation[] = ['MANAGER', 'STOCKKEEPER', 'CASHIER'];

const pageAccess: Record<string, POSOccupation[]> = {
  '/pos': ['CASHIER'],
  '/products': ['STOCKKEEPER', 'CASHIER'],
  '/barcode-scanner': ['STOCKKEEPER', 'CASHIER'],
  '/suppliers': ['MANAGER', 'STOCKKEEPER'],
  '/category': ['MANAGER', 'STOCKKEEPER'],
  '/stores': ['MANAGER'],
  '/orders': ['MANAGER', 'STOCKKEEPER', 'CASHIER'],
  '/reports': ['MANAGER', 'STOCKKEEPER'],
  '/deliveries': ['MANAGER', 'STOCKKEEPER'],
};

function isPOSOccupation(value: string): value is POSOccupation {
  return occupations.some((occupation) => occupation === value);
}

export function getPOSOccupation(
  user: Pick<UserWithRelations, 'role' | 'occupation'>,
): POSOccupation | null {
  if (user.occupation && user.occupation === user.role) return user.occupation;
  return isPOSOccupation(user.role) ? user.role : null;
}

export function getOccupationDashboardHref(occupation: POSOccupation) {
  return `/${occupation.toLowerCase()}/dashboard`;
}

export function canAccessPosPage(user: UserWithRelations, pathname: string) {
  if (user.role === 'ADMIN' && user.accountType !== 'staff') return true;

  const occupation = getPOSOccupation(user);
  if (!occupation) return false;
  if (pathname === getOccupationDashboardHref(occupation)) return true;
  if (pathname === '/dashboard') return false;

  const page = Object.entries(pageAccess).find(
    ([path]) => pathname === path || pathname.startsWith(`${path}/`),
  );
  return page?.[1].includes(occupation) ?? false;
}

export function canAccessPosApi(
  occupation: POSOccupation | undefined,
  pathname: string,
  method: string,
) {
  if (!occupation) return false;

  if (pathname === '/api/company-profile' && method === 'GET') return true;

  if (pathname === '/api/products' || pathname === '/api/products/') {
    if (method === 'GET') return ['MANAGER', 'STOCKKEEPER', 'CASHIER'].includes(occupation);
    return method === 'POST' && occupation === 'STOCKKEEPER';
  }
  if (pathname === '/api/products/stock' || pathname === '/api/products/stock/') {
    return ['GET', 'POST'].includes(method) && occupation === 'STOCKKEEPER';
  }
  if (/^\/api\/products\/[^/]+\/?$/.test(pathname)) {
    return ['PUT', 'DELETE'].includes(method) && occupation === 'STOCKKEEPER';
  }

  if (pathname === '/api/sales' || pathname === '/api/sales/') {
    if (method === 'GET') return ['CASHIER', 'MANAGER', 'STOCKKEEPER'].includes(occupation);
    return method === 'POST' && (occupation === 'CASHIER' || occupation === 'MANAGER');
  }
  if (/^\/api\/sales\/\d+\/returns\/?$/.test(pathname)) {
    return method === 'POST' && (occupation === 'CASHIER' || occupation === 'MANAGER');
  }
  if (pathname === '/api/shifts' || pathname === '/api/shifts/') {
    return ['GET', 'POST'].includes(method) && occupation === 'CASHIER';
  }
  if (/^\/api\/shifts\/\d+\/close\/?$/.test(pathname)) {
    return method === 'POST' && occupation === 'CASHIER';
  }
  if (pathname === '/api/inventory/alerts' || pathname === '/api/inventory/alerts/') {
    return method === 'GET' && (occupation === 'MANAGER' || occupation === 'STOCKKEEPER');
  }
  if (pathname === '/api/deliveries' || pathname === '/api/deliveries/') {
    return ['GET', 'POST'].includes(method) && (occupation === 'MANAGER' || occupation === 'STOCKKEEPER');
  }
  if (pathname === '/api/reports/sales' || pathname === '/api/reports/sales/') {
    return method === 'GET' && (occupation === 'MANAGER' || occupation === 'STOCKKEEPER');
  }

  if (pathname === '/api/stores' || pathname === '/api/stores/') {
    if (method === 'GET') return occupation === 'MANAGER' || occupation === 'STOCKKEEPER';
    return method === 'POST' && occupation === 'MANAGER';
  }
  if (/^\/api\/stores\/[^/]+\/?$/.test(pathname)) {
    return ['PUT', 'DELETE'].includes(method) && occupation === 'MANAGER';
  }

  if (
    ['/api/suppliers', '/api/suppliers/', '/api/categories', '/api/categories/'].includes(pathname)
  ) {
    return ['GET', 'POST'].includes(method) &&
      (occupation === 'MANAGER' || occupation === 'STOCKKEEPER');
  }
  if (/^\/api\/(suppliers|categories)\/[^/]+\/?$/.test(pathname)) {
    return ['PUT', 'DELETE'].includes(method) &&
      (occupation === 'MANAGER' || occupation === 'STOCKKEEPER');
  }

  return false;
}
