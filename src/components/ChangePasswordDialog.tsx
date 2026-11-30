import { useState, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

/** Permite ao usuário logado trocar a própria senha. */
export default function ChangePasswordDialog({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const fechar = (v: boolean) => {
    setOpen(v);
    if (!v) { setSenha(''); setConfirmacao(''); setErro(''); }
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (senha.length < 6) return setErro('A senha precisa ter pelo menos 6 caracteres.');
    if (senha !== confirmacao) return setErro('As senhas não conferem.');
    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvando(false);
    if (error) {
      setErro(/different from the old/i.test(error.message)
        ? 'A nova senha precisa ser diferente da atual.'
        : 'Não foi possível trocar a senha. Tente novamente.');
      return;
    }
    toast.success('Senha alterada com sucesso');
    fechar(false);
  };

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Trocar senha</DialogTitle>
          <DialogDescription>Use pelo menos 6 caracteres.</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-3">
          <Input type="password" autoComplete="new-password" placeholder="Nova senha" value={senha}
            onChange={e => setSenha(e.target.value)} className="h-12 text-base" required />
          <Input type="password" autoComplete="new-password" placeholder="Repita a nova senha" value={confirmacao}
            onChange={e => setConfirmacao(e.target.value)} className="h-12 text-base" required />
          {erro && <p role="alert" className="text-destructive text-sm font-medium">{erro}</p>}
          <Button type="submit" className="w-full h-12 text-base font-semibold" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Salvar nova senha'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
