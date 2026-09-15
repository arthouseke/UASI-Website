import { redirect } from 'next/navigation';

// The old multi-stage auth wizard lived at /auth. All entry points now point at
// /login and /signup — this page only catches stale links and bookmarks.
export default function AuthPage() {
  redirect('/login');
}