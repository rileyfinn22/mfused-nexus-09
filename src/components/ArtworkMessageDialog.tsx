import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Mail } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: { id: string; name: string };
  artwork?: { id: string; filename: string };
  type: 'question' | 'proof';
  onSent?: () => void;
}

export function ArtworkMessageDialog({ open, onOpenChange, product, artwork, type, onSent }: Props) {
  const [recipients, setRecipients] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const { toast } = useToast();
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSelected([]);
    setReviewing(false);
    setRecipients([]);
    setError('');
    setLoading(true);
    setMessage('');
    setSubject('');
    void (async () => {
      try {
        const { data, error: invokeError } = await supabase.functions.invoke('send-proof-notification', {
          body: { action: 'list_recipients', product_id: product.id, message_type: type, artwork_id: artwork?.id },
        });
        if (invokeError) {
          const details = await invokeError.context?.json?.().catch(() => null);
          throw new Error(details?.error || invokeError.message);
        }
        if (data?.error) throw new Error(data.error);
        if (!cancelled) {
          setRecipients(data.recipients ?? []);
          setSubject(data.subject);
          setMessage(data.message ?? '');
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load recipients');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, product.id, type, artwork?.id]);

  const send = async () => {
    if (!reviewing || sending || !selected.length || !message.trim() || !subject.trim()) return;
    setSending(true);
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('send-proof-notification', {
        body: { action: 'send', product_id: product.id, message_type: type, artwork_id: artwork?.id, recipient_emails: selected, subject, message },
      });
      if (invokeError) {
        const details = await invokeError.context?.json?.().catch(() => null);
        throw new Error(details?.error || invokeError.message);
      }
      if (data?.error) throw new Error(data.error);
      toast({ title: type === 'question' ? 'Question sent' : 'Customer notified', description: `Email sent to ${data.recipients} selected recipient${data.recipients === 1 ? '' : 's'}.${data.warning ? ` ${data.warning}` : ''}` });
      onOpenChange(false);
      onSent?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send email');
    } finally { setSending(false); }
  };

  return <Dialog open={open} onOpenChange={(value) => { if (!sending) onOpenChange(value); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{type === 'question' ? 'Ask a question' : 'Notify customer'}</DialogTitle>
        <DialogDescription>{artwork?.filename || product.name}</DialogDescription>
      </DialogHeader>
      {reviewing ? <div className="space-y-3">
        <p className="font-medium">This email will go only to:</p>
        <ul className="space-y-1">{selected.map(email => <li key={email} className="text-sm break-all">{email}</li>)}</ul>
        <p className="text-sm text-muted-foreground">No other company contacts will be emailed or copied.</p>
        <p className="font-medium break-words">{subject}</p>
        <p className="text-sm whitespace-pre-wrap break-words">{message}</p>
      </div> : loading ? <p className="flex gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading recipients…</p> : <>
        <p className="text-sm text-muted-foreground">Uploading a proof does not email customers. Choose who should receive this message; nobody is selected automatically.</p>
        <div className="max-h-40 overflow-y-auto space-y-3">
          <Label>Recipients</Label>
          {recipients.map(email => <label key={email} className="flex items-start gap-3 text-sm cursor-pointer">
            <Checkbox aria-label={email} checked={selected.includes(email)} disabled={sending} onCheckedChange={checked => setSelected(prev => checked === true ? [...prev, email] : prev.filter(value => value !== email))} />
            <span className="break-all">{email}</span>
          </label>)}
        </div>
        <div className="space-y-2"><Label htmlFor="art-message-subject">Subject</Label><Input id="art-message-subject" value={subject} onChange={e => setSubject(e.target.value)} maxLength={200} disabled={sending} /></div>
        <div className="space-y-2"><Label htmlFor="art-message-body">Message</Label><Textarea id="art-message-body" value={message} onChange={e => setMessage(e.target.value)} rows={5} maxLength={5000} disabled={sending} /></div>
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" disabled={sending} onClick={() => onOpenChange(false)}>Cancel</Button>
        {reviewing && <Button variant="outline" disabled={sending} onClick={() => setReviewing(false)}>Edit recipients</Button>}
        <Button onClick={reviewing ? send : () => setReviewing(true)} disabled={sending || loading || !selected.length || !message.trim() || !subject.trim()}>{sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Mail className="h-4 w-4 mr-2" />}{reviewing ? 'Send email' : 'Review email'}{selected.length ? ` (${selected.length})` : ''}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}