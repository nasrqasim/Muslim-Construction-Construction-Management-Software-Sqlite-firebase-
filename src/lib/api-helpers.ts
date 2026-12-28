import { NextResponse } from 'next/server';

export function handleApiError(err: unknown) {
  if (err instanceof Error) {
    if (err.message === 'UNAUTHORIZED') {
      return NextResponse.json({ error: 'Authentication required. Please sign in.' }, { status: 401 });
    }
    if (err.message === 'FORBIDDEN') {
      return NextResponse.json({ error: 'You do not have permission for this action.' }, { status: 403 });
    }
    if (err.message.includes('UNIQUE constraint failed')) {
      return NextResponse.json({ error: 'A duplicate record with this identifier already exists.' }, { status: 409 });
    }
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  return NextResponse.json({ error: 'Unexpected server error.' }, { status: 500 });
}
