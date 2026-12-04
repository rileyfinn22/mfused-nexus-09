import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';

type Message = Database['public']['Tables']['artwork_messages']['Row'];
export function ArtworkMessageHistory({ productId, refreshKey = 0 }: { productId: string; refreshKey?: number }) {
  const [messages, setMessages] = useState<Message[]>([]);
  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    void supabase.from('artwork_messages').select('*').eq('product_id', productId).order('created_at', { ascending: false }).limit(20).then(({ data }) => {
      if (!cancelled) setMessages(data ?? []);
    });
    return () => { cancelled = true; };
  }, [productId, refreshKey]);
  if (!messages.length) return null;
  return <section className="space-y-3 border-t pt-4">
    <h3 className="font-semibold">Artwork correspondence</h3>
    {messages.map(message => <article key={message.id} className="border-b pb-3 space-y-1 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><h4 className="font-medium">{message.subject}</h4><span className="text-muted-foreground">{new Date(message.created_at).toLocaleString()}</span></div>
      <p className="text-muted-foreground break-all">From: {message.sender_email} · To: {message.recipient_emails.join(', ')}</p>
      <p className="whitespace-pre-wrap break-words">{message.message}</p>
    </article>)}
  </section>;
}