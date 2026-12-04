import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { getApiAuth } from '@/lib/api-auth';
import { getDb } from '@/lib/db';
import { THEME_IDS, parseAppearance } from '@/lib/themes';

const appearanceSchema = z.object({ theme:z.enum(THEME_IDS), effects:z.boolean(), intensity:z.number().int().min(0).max(100) }).strict();
export async function GET(request: Request) {
  const auth = await getApiAuth(request, { allowLockedProfile:true });
  if (!auth) return NextResponse.json({ error:'Entre na sua conta.' }, { status:401 });
  const user = await (await getDb()).collection('users').findOne({ _id:new ObjectId(auth.userId) }, { projection:{ appearance:1, isSuspended:1 } });
  if (!user || user.isSuspended) return NextResponse.json({ error:'Conta indisponível.' }, { status:403 });
  return NextResponse.json({ appearance:parseAppearance(user.appearance) }, { headers:{ 'Cache-Control':'private, no-store' } });
}
export async function PUT(request: Request) {
  const auth = await getApiAuth(request, { allowLockedProfile:true });
  if (!auth) return NextResponse.json({ error:'Entre na sua conta.' }, { status:401 });
  if (request.headers.get("x-appearance-owner") !== auth.userId) return NextResponse.json({ error:"Conta alterada. Atualize a p?gina." }, { status:409 });
  const parsed = appearanceSchema.safeParse(await request.json().catch(()=>null));
  if (!parsed.success) return NextResponse.json({ error:'Preferência inválida.' }, { status:400 });
  const result = await (await getDb()).collection('users').updateOne({ _id:new ObjectId(auth.userId), isSuspended:{ $ne:true } }, { $set:{ appearance:parsed.data } });
  if (!result.matchedCount) return NextResponse.json({ error:'Conta indisponível.' }, { status:403 });
  return NextResponse.json({ appearance:parsed.data }, { headers:{ 'Cache-Control':'private, no-store' } });
}
