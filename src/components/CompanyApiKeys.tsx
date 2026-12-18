import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Copy, KeyRound, Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";

interface ApiKeyRow {
  id: string;
  label: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

const API_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/customer-api`;

/**
 * Staff-only: read-only API keys for one company (brands, customer art + proofs,
 * production rows). Renders nothing for anyone who is not vibe_admin; the RPCs and
 * RLS refuse them too.
 */
export function CompanyApiKeys({ companyId }: { companyId: string }) {
  const [isStaff, setIsStaff] = useState(false);
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.rpc("has_role", { _user_id: user.id, _role: "vibe_admin" });
      setIsStaff(!!data);
    })();
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await (supabase as any)
      .from("company_api_keys")
      .select("id, label, key_prefix, created_at, last_used_at, revoked_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Error loading API keys:", error);
      return;
    }
    setKeys((data || []) as ApiKeyRow[]);
  }, [companyId]);

  useEffect(() => {
    if (isStaff) load();
  }, [isStaff, load]);

  if (!isStaff) return null;

  const create = async () => {
    setBusy(true);
    try {
      const { data, error } = await (supabase as any).rpc("create_company_api_key", {
        p_company_id: companyId,
        p_label: label,
      });
      if (error) throw error;
      setNewKey(data as string);
      setLabel("");
      load();
    } catch (error: any) {
      toast({ title: "Couldn't create key", description: error?.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    const { error } = await (supabase as any).rpc("revoke_company_api_key", { p_key_id: id });
    if (error) {
      toast({ title: "Couldn't revoke key", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Key revoked", description: "Calls with it now fail." });
    load();
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied" });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-4 w-4" />
          API access
        </CardTitle>
        <CardDescription>
          Read-only keys for this company's own system: brands, each product's approved proof,
          and production rows. No invoices, PO numbers, costs or vendors.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <span className="font-mono truncate">{API_BASE}</span>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copy(API_BASE)}>
            <Copy className="h-3 w-3" />
          </Button>
        </div>

        {newKey && (
          <div className="rounded-md border border-border bg-muted/50 p-3 space-y-2">
            <p className="text-sm font-medium">Copy this key now. It won't be shown again.</p>
            <div className="flex items-center gap-2">
              <code className="text-xs break-all flex-1">{newKey}</code>
              <Button size="sm" variant="outline" onClick={() => copy(newKey)}>
                <Copy className="h-3 w-3 mr-1" /> Copy
              </Button>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setNewKey(null)}>Done</Button>
          </div>
        )}

        <div className="flex gap-2">
          <Input
            placeholder="Label, e.g. Nutrastrips customer portal"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <Button onClick={create} disabled={busy || !label.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create key"}
          </Button>
        </div>

        {keys.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Label</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last used</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.map((k) => (
                <TableRow key={k.id} className={k.revoked_at ? "opacity-50" : undefined}>
                  <TableCell>{k.label}</TableCell>
                  <TableCell className="font-mono text-xs">{k.key_prefix}…</TableCell>
                  <TableCell className="text-xs">{new Date(k.created_at).toLocaleDateString()}</TableCell>
                  <TableCell className="text-xs">
                    {k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "Never"}
                  </TableCell>
                  <TableCell className="text-right">
                    {k.revoked_at ? (
                      <span className="text-xs text-muted-foreground">Revoked</span>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => revoke(k.id)}>Revoke</Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
