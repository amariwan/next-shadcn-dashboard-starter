// ============================================================
// Route Handler — Products (list + create)
// ============================================================
// Used with Pattern 2 (Route Handlers + ORM) or Pattern 3 (BFF).
//
// Fullstack (ORM): Replace fakeProducts calls with your ORM
//   const products = await db.query.products.findMany({ ... })
//
// BFF (proxy): Replace with fetch to your external backend
//   const res = await fetch(`${BACKEND_URL}/products?${searchParams}`, {
//     headers: { Authorization: `Bearer ${token}` }
//   })
//   return NextResponse.json(await res.json())
//
// Current: Mock (in-memory fake data for demo/prototyping)
// ============================================================

import { fakeProducts } from '@/constants/mock-api';
import { productMutationSchema } from '@/features/products/schemas/product';
import { auth } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';

async function requireSessionOr401() {
  const session = await auth();
  if (session?.user?.id) return null;
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export async function GET(request: NextRequest) {
  const unauthenticated = await requireSessionOr401();
  if (unauthenticated) return unauthenticated;

  const { searchParams } = request.nextUrl;

  const page = Number(searchParams.get('page') ?? 1);
  const limit = Number(searchParams.get('limit') ?? 10);
  const categories = searchParams.get('categories') ?? undefined;
  const search = searchParams.get('search') ?? undefined;
  const sort = searchParams.get('sort') ?? undefined;

  const data = await fakeProducts.getProducts({
    page,
    limit,
    ...(categories ? { categories } : {}),
    ...(search ? { search } : {}),
    ...(sort ? { sort } : {})
  });

  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const unauthenticated = await requireSessionOr401();
  if (unauthenticated) return unauthenticated;

  const parsed = productMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 }
    );
  }
  const data = await fakeProducts.createProduct(parsed.data);
  return NextResponse.json(data, { status: 201 });
}
