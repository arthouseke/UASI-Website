import { redirect } from 'next/navigation';
import LandingPage from '@/components/LandingPage';
import { createClient } from '@/lib/supabase/server';

export default async function Home() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  // A signed-in user should never land on the marketing page — take them straight in.
  if (data.user) {
    redirect('/dashboard');
  }
  return <LandingPage />;
}
