import Link from 'next/link';
export default function NotFound() {
  return <main className="wyz-page min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center md:pl-24"><span className="text-7xl font-bold text-primary">404</span><h1 className="text-3xl font-semibold">Esta cena não está no catálogo.</h1><p className="max-w-md text-muted-foreground">O endereço pode ter mudado. Volte ao início para encontrar sua próxima sessão.</p><Link href="/" className="rounded-xl bg-primary text-primary-foreground px-6 py-3 font-semibold">Voltar ao início</Link></main>;
}
