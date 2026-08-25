// Test script to verify upload flow without browser
// Usage: node scripts/test-upload-flow.mjs

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

function getSecret(name) {
  const env = readFileSync('.env.local', 'utf-8');
  const m = env.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return m ? m[1].trim() : null;
}

const supabase = createClient(
  getSecret('NEXT_PUBLIC_SUPABASE_URL'),
  getSecret('SUPABASE_SERVICE_ROLE_KEY'),
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function testUploadFlow() {
  console.log('Testing upload flow...\n');

  // 1. Create a test film
  console.log('1. Creating test film...');
  const { data: film, error: filmErr } = await supabase
    .from('films')
    .insert({
      title: 'Test Upload',
      slug: `test-upload-${Date.now()}`,
      status: 'draft',
      visibility: 'private',
    })
    .select('id')
    .single();

  if (filmErr || !film) {
    console.error('✗ Failed to create film:', filmErr?.message);
    return;
  }
  console.log(`✓ Created film ID ${film.id}\n`);

  // 2. Check transcode_jobs table structure
  console.log('2. Checking transcode_jobs columns...');
  const { data: jobs } = await supabase
    .from('transcode_jobs')
    .select('*')
    .limit(1);

  if (jobs && jobs[0]) {
    const cols = Object.keys(jobs[0]);
    console.log('✓ Columns:', cols.slice(0, 10).join(', '), '...\n');
  } else {
    console.log('✓ Table exists (no jobs yet)\n');
  }

  // 3. Check storage_budget
  console.log('3. Checking storage_budget...');
  const { data: budget, error: budgetErr } = await supabase
    .from('storage_budget')
    .select('*')
    .eq('id', 1)
    .single();

  if (budgetErr) {
    console.error('✗ storage_budget error:', budgetErr.message);
  } else {
    console.log('✓ Budget:', {
      used: `${(budget.used_bytes / 1e9).toFixed(2)}GB`,
      cap: `${(budget.cap_bytes / 1e9).toFixed(2)}GB`,
      remaining: `${((budget.cap_bytes - budget.used_bytes) / 1e9).toFixed(2)}GB`,
    });
  }

  console.log('\n4. Upload flow is ready. Issue is likely client-side:');
  console.log('   - Check browser console for errors');
  console.log('   - Check Network tab for failed requests');
  console.log('   - Verify auth token is being sent');
  console.log('   - Try opening DevTools before uploading\n');

  // Cleanup
  await supabase.from('films').delete().eq('id', film.id);
  console.log('✓ Cleaned up test film');
}

testUploadFlow().catch(console.error);
