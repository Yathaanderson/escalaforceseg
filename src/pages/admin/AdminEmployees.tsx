import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { chamarAdminUsuarios } from '@/lib/adminUsuarios';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Search, UserCheck, UserX, Pencil } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';

function formatBRL(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function AdminEmployees() {
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [cpf, setCpf] = useState('');
  const [telefone, setTelefone] = useState('');
  const [funcao, setFuncao] = useState('Vigilante');
  const [dadosPagamento, setDadosPagamento] = useState('');
  const [valorDiaria, setValorDiaria] = useState('');
  const [salarioMensal, setSalarioMensal] = useState('');
  const [valorExtra, setValorExtra] = useState('');
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [editingTemAcesso, setEditingTemAcesso] = useState(false);
  const qc = useQueryClient();

  const { data: funcionarios = [] } = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('nome');
      if (error) throw error;
      return data;
    },
  });

  const resetForm = () => {
    setEditingId(null);
    setEditingTemAcesso(false);
    setNome(''); setEmail(''); setCpf(''); setTelefone(''); setFuncao('Vigilante'); setDadosPagamento('');
    setValorDiaria(''); setSalarioMensal(''); setValorExtra(''); setUsuario(''); setSenha('');
  };

  const dadosPerfil = () => ({
    cpf: cpf || null, telefone: telefone || null, funcao, dados_pagamento: dadosPagamento || null,
    valor_diaria: Number(valorDiaria) || 0,
    salario_mensal: Number(salarioMensal) || 0,
    valor_extra: Number(valorExtra) || 0,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (senha) {
        // Com acesso ao app: conta criada no servidor, já confirmada
        if (!usuario.trim()) throw new Error('Informe o usuário de login para dar acesso ao app');
        await chamarAdminUsuarios({
          action: 'criar', nome, usuario: usuario.trim(), senha, email: email.trim() || undefined, perfil: dadosPerfil(),
        });
      } else {
        // Sem acesso ao app: só o cadastro (para escala e folha)
        const { error } = await supabase.from('profiles').insert({
          id: crypto.randomUUID(), nome, ...dadosPerfil(), usuario: null, email: null,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profiles'] });
      toast.success(senha ? `Funcionário criado. Login: ${usuario.trim().toLowerCase()}` : 'Funcionário cadastrado (sem acesso ao app)');
      setDialogOpen(false); resetForm();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingId) return;
      const { error } = await supabase.from('profiles').update({
        nome, ...dadosPerfil(),
        ...(editingTemAcesso ? { usuario: usuario.trim().toLowerCase() || null } : {}),
      }).eq('id', editingId);
      if (error) throw error;
      if (senha) await chamarAdminUsuarios({ action: 'redefinir_senha', user_id: editingId, senha });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profiles'] });
      toast.success(senha ? 'Funcionário atualizado e senha redefinida' : 'Funcionário atualizado');
      setDialogOpen(false); resetForm();
    },
    onError: (err: Error) => {
      qc.invalidateQueries({ queryKey: ['profiles'] });
      toast.error(err.message);
    },
  });

  const toggleAtivoMutation = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase.from('profiles').update({ ativo: !ativo }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profiles'] });
      toast.success('Status atualizado');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleEdit = (f: (typeof funcionarios)[number]) => {
    setEditingId(f.id);
    setEditingTemAcesso(!!f.email);
    setSenha('');
    setNome(f.nome);
    setEmail('');
    setCpf(f.cpf || '');
    setTelefone(f.telefone || '');
    setFuncao(f.funcao || 'Vigilante');
    setDadosPagamento(f.dados_pagamento || '');
    setValorDiaria(String(f.valor_diaria || 0));
    setSalarioMensal(String(f.salario_mensal || 0));
    setValorExtra(String(f.valor_extra || 0));
    setUsuario(f.usuario || '');
    setDialogOpen(true);
  };

  const filtered = funcionarios.filter(f =>
    f.nome.toLowerCase().includes(search.toLowerCase()) ||
    (f.funcao || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="relative flex-1 w-full sm:max-w-sm">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar funcionário..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10 h-11" />
        </div>
        <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="gap-2 h-11" onClick={() => resetForm()}><Plus size={18} /> Novo funcionário</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editingId ? 'Editar Funcionário' : 'Novo Funcionário'}</DialogTitle></DialogHeader>
            <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (editingId) updateMutation.mutate(); else createMutation.mutate(); }}>
              <Input placeholder="Nome completo" value={nome} onChange={e => setNome(e.target.value)} className="h-11" required />
              {!editingId ? (
                <fieldset className="rounded-lg border border-border p-3 space-y-2">
                  <legend className="px-1 text-xs font-semibold text-muted-foreground">Acesso ao app (opcional)</legend>
                  <Input placeholder="Usuário de login (ex: joao.silva)" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    value={usuario} onChange={e => setUsuario(e.target.value)} className="h-11" />
                  <Input placeholder="Senha inicial (mín. 6 caracteres)" type="text" autoComplete="off" minLength={6}
                    value={senha} onChange={e => setSenha(e.target.value)} className="h-11" />
                  <Input placeholder="E-mail (opcional)" type="email" value={email} onChange={e => setEmail(e.target.value)} className="h-11" />
                  <p className="text-xs text-muted-foreground">Deixe a senha em branco para cadastrar só para escala e folha, sem acesso ao app.</p>
                </fieldset>
              ) : editingTemAcesso ? (
                <fieldset className="rounded-lg border border-border p-3 space-y-2">
                  <legend className="px-1 text-xs font-semibold text-muted-foreground">Acesso ao app</legend>
                  <Input placeholder="Usuário de login" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    value={usuario} onChange={e => setUsuario(e.target.value)} className="h-11" />
                  <Input placeholder="Nova senha (deixe em branco para manter)" type="text" autoComplete="off" minLength={6}
                    value={senha} onChange={e => setSenha(e.target.value)} className="h-11" />
                </fieldset>
              ) : (
                <p className="text-xs text-muted-foreground">Este funcionário não tem acesso ao app.</p>
              )}
              <Input placeholder="CPF" value={cpf} onChange={e => setCpf(e.target.value)} className="h-11" />
              <Input placeholder="Telefone" value={telefone} onChange={e => setTelefone(e.target.value)} className="h-11" />
              <Input placeholder="Função (ex: Vigilante)" value={funcao} onChange={e => setFuncao(e.target.value)} className="h-11" />
              <Input placeholder="Valor da diária (R$)" type="number" step="0.01" min="0" value={valorDiaria} onChange={e => setValorDiaria(e.target.value)} className="h-11" />
              <Input placeholder="Salário mensal (R$)" type="number" step="0.01" min="0" value={salarioMensal} onChange={e => setSalarioMensal(e.target.value)} className="h-11" />
              <Input placeholder="Valor extra (R$)" type="number" step="0.01" min="0" value={valorExtra} onChange={e => setValorExtra(e.target.value)} className="h-11" />
              <Input placeholder="Conta bancária ou Chave PIX" value={dadosPagamento} onChange={e => setDadosPagamento(e.target.value)} className="h-11" />
              <Button type="submit" className="w-full h-11" disabled={editingId ? updateMutation.isPending : createMutation.isPending}>
                {editingId ? (updateMutation.isPending ? 'Salvando...' : 'Salvar alterações') : (createMutation.isPending ? 'Salvando...' : 'Salvar')}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left px-4 py-3 font-semibold text-foreground">Nome</th>
                <th className="text-left px-4 py-3 font-semibold text-foreground hidden sm:table-cell">CPF</th>
                <th className="text-left px-4 py-3 font-semibold text-foreground hidden md:table-cell">Telefone</th>
                <th className="text-left px-4 py-3 font-semibold text-foreground">Função</th>
                <th className="text-right px-4 py-3 font-semibold text-foreground hidden lg:table-cell">Diária</th>
                <th className="text-right px-4 py-3 font-semibold text-foreground hidden lg:table-cell">Salário</th>
                <th className="text-center px-4 py-3 font-semibold text-foreground">Status</th>
                <th className="text-center px-4 py-3 font-semibold text-foreground">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(f => (
                <tr key={f.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium text-foreground">
                    {f.nome}
                    <span className="block text-xs font-normal text-muted-foreground">{f.usuario ? `login: ${f.usuario}` : 'sem acesso ao app'}</span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell">{f.cpf || '—'}</td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{f.telefone || '—'}</td>
                  <td className="px-4 py-3 text-foreground">{f.funcao || '—'}</td>
                  <td className="px-4 py-3 text-right text-foreground hidden lg:table-cell">{formatBRL(Number(f.valor_diaria) || 0)}</td>
                  <td className="px-4 py-3 text-right text-foreground hidden lg:table-cell">{formatBRL(Number(f.salario_mensal) || 0)}</td>
                  <td className="px-4 py-3 text-center">
                    <button onClick={() => toggleAtivoMutation.mutate({ id: f.id, ativo: f.ativo })} className="cursor-pointer">
                      {f.ativo ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-success"><UserCheck size={14} /> Ativo</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-destructive"><UserX size={14} /> Inativo</span>
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Editar ${f.nome}`} onClick={() => handleEdit(f)}>
                        <Pencil size={14} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}