import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { convertWalkInToRegularCustomer } from '@/lib/erp-engine';
import { handleApiError } from '@/lib/api-helpers';

export async function POST(req: Request) {
  try {
    const user = await requireAuth('canManageOperations');
    const body = await req.json();
    if (!body.roznamchaId) {
      return NextResponse.json({ error: 'roznamchaId is required.' }, { status: 400 });
    }
    const result = await convertWalkInToRegularCustomer(
      body.roznamchaId,
      {
        existingCustomerId: body.existingCustomerId,
        name: body.name,
        phone: body.phone,
      },
      user
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
