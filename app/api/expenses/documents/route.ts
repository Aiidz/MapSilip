import { NextRequest, NextResponse } from 'next/server';
import { assertRequestOrigin } from '@/app/lib/backend/auth/dependencies';
import { BackendError, publicBackendError } from '@/app/lib/backend/security';
import { executeStaffOperation } from '@/app/lib/backend/server';
import { expenseBucket, expenseDocumentKinds, isExpenseId } from '@/app/lib/owner-expenses';
import { normalizeUpload, readUploadForm } from '@/app/lib/uploads/server';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const extensions: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

function failure(error: unknown) {
  const safe = publicBackendError(error);
  return NextResponse.json({ error: safe.code, message: safe.message }, { status: safe.status, headers });
}

export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id') ?? '';
    const kind = request.nextUrl.searchParams.get('kind');
    if (!isExpenseId(id) || (kind !== null && !Object.hasOwn(expenseDocumentKinds, kind))) throw new BackendError('invalid_input');
    return await executeStaffOperation('finance.read', async client => {
      const bucket = client.storage.from(expenseBucket);
      if (kind) {
        const result = await bucket.download(`${id}/${kind}`);
        if (result.error || !result.data) throw new BackendError('unavailable');
        const extension = extensions[result.data.type];
        if (!extension) throw new BackendError('unavailable');
        return new NextResponse(result.data, { headers: {
          ...headers, 'Content-Type': result.data.type,
          'Content-Disposition': `attachment; filename="expense-${kind}.${extension}"`,
        } });
      }
      const result = await bucket.list(id, { limit: 2 });
      if (result.error) throw new BackendError('unavailable');
      return NextResponse.json(result.data.map(item => item.name).filter(name => Object.hasOwn(expenseDocumentKinds, name)), { headers });
    });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    assertRequestOrigin(request);
    return await executeStaffOperation('finance.read', async client => {
      let form: FormData;
      try { form = await readUploadForm(request); } catch { throw new BackendError('invalid_input'); }
      const id = form.get('id');
      const kind = form.get('kind');
      const file = form.get('file');
      if (typeof id !== 'string' || !isExpenseId(id) || typeof kind !== 'string' ||
        !Object.hasOwn(expenseDocumentKinds, kind) || !(file instanceof File) || !Object.hasOwn(extensions, file.type)) {
        throw new BackendError('invalid_input');
      }
      let original: Awaited<ReturnType<typeof normalizeUpload>>;
      try { original = await normalizeUpload(new Uint8Array(await file.arrayBuffer()), file.type, 'contract'); }
      catch { throw new BackendError('invalid_input'); }
      const { error } = await client.storage.from(expenseBucket).upload(`${id}/${kind}`, original.bytes, { contentType: original.mime, upsert: true });
      if (error) throw new BackendError('unavailable');
      return NextResponse.json({ ok: true }, { headers });
    });
  } catch (error) { return failure(error); }
}
