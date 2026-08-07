import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
      return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
    }

    const Stripe = (await import('stripe')).default;
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const sig = req.headers.get('stripe-signature');
    if (!sig) return NextResponse.json({ error: 'Missing signature' }, { status: 400 });

    const rawBody = await req.text();
    let event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
    } catch {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as any;
      const userId = session.metadata?.userId || session.client_reference_id;
      if (userId && session.subscription) {
        const { createServiceClient } = await import('@/lib/supabase/server');
        const supabase = createServiceClient();
        await (supabase as any).from('subscriptions').upsert({
          user_id: userId,
          stripe_subscription_id: session.subscription,
          status: 'active',
          plan: 'standard',
          amount: session.amount_total ? session.amount_total / 100 : 0,
          currency: session.currency || 'USD',
          current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        }, { onConflict: 'stripe_subscription_id' });
      }
    }

    if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as any;
      const { createServiceClient } = await import('@/lib/supabase/server');
      const supabase = createServiceClient();
      await (supabase as any).from('subscriptions').update({
        status: sub.status === 'active' ? 'active' : sub.status === 'past_due' ? 'past_due' : 'canceled',
        current_period_end: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : undefined,
      }).eq('stripe_subscription_id', sub.id);
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    console.error('Stripe webhook error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
