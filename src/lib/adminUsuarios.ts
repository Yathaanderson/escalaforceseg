import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

type Acao =
  | { action: 'criar'; nome: string; usuario: string; senha: string; email?: string; perfil: Record<string, unknown> }
  | { action: 'redefinir_senha'; user_id: string; senha: string };

/** Chama a função de servidor admin-usuarios e devolve a mensagem de erro em português, se houver. */
export async function chamarAdminUsuarios(body: Acao) {
  const { data, error } = await supabase.functions.invoke('admin-usuarios', { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const detalhe = await error.context.json().catch(() => null);
      throw new Error(detalhe?.error || 'Não foi possível concluir a operação.');
    }
    throw new Error('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.');
  }
  return data;
}
