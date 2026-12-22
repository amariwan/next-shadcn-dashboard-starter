// ============================================================
// Route Handler — Single Product (get + update)
// ============================================================
// See src/app/api/products/route.ts for pattern documentation.
// ============================================================

import { fakeProducts } from '@/constants/mock-api';
import { productMutationSchema } from '@/features/products/schemas/product';
import { auth } from '@/lib/auth';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ id: string }> };

async function requireSessionOr401() {
  const session = await auth();
  if (session?.user?.id) return null;
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export async function GET(request: NextRequest, { params }: Params) {
  const unauthenticated = await requireSessionOr401();
  if (unauthenticated) return unauthenticated;

  const { id } = await params;
  const data = await fakeProducts.getProductById(Number(id));

  if (!data.success) {
    return NextResponse.json(data, { status: 404 });
  }

  return NextResponse.json(data);
}

export async function PUT(request: NextRequest, { params }: Params) {
  const unauthenticated = await requireSessionOr401();
  if (unauthenticated) return unauthenticated;

  const { id } = await params;
  const parsed = productMutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 }
    );
  }
  const data = await fakeProducts.updateProduct(Number(id), parsed.data);

  if (!data.success) {
    return NextResponse.json(data, { status: 404 });
  }

  return NextResponse.json(data);
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const unauthenticated = await requireSessionOr401();
  if (unauthenticated) return unauthenticated;

  const { id } = await params;
  const data = await fakeProducts.deleteProduct(Number(id));

  if (!data.success) {
    return NextResponse.json(data, { status: 404 });
  }

  return NextResponse.json(data);
}
