import { redirect } from 'next/navigation';

// /developers se eliminó — cada API tiene su landing propia:
// - /carbon (Carbon API)
// - /mediaforge (MediaForge API)
// - /tasacion (Motor de Tasación API)
// - /bench (ByeBut Bench API)
// Redirigir a enterprise para contacto B2B
export default function DevelopersPage() {
  redirect('/enterprise');
}
