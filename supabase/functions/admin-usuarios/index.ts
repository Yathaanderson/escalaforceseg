// Edge Function: gerenciamento de contas de acesso pelo admin.
// Cria contas já confirmadas (sem depender de e-mail de confirmação) e redefine senhas.
// Só aceita chamadas de um usuário logado com papel "admin".
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.98.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const DOMINIO_INTERNO = "usuarios.escalapro.app";

function normalizarUsuario(u: unknown): string {
  return String(u ?? "").trim().toLowerCase();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Método não permitido" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Quem está chamando?
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: caller, error: callerError } = await admin.auth.getUser(token);
  if (callerError || !caller.user) return json(401, { error: "Sessão inválida. Entre novamente." });

  const { data: isAdmin } = await admin
    .from("user_roles").select("id").eq("user_id", caller.user.id).eq("role", "admin").maybeSingle();
  if (!isAdmin) return json(403, { error: "Apenas administradores podem fazer isso." });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(400, { error: "Requisição inválida" }); }

  if (body.action === "criar") {
    const nome = String(body.nome ?? "").trim();
    const usuario = normalizarUsuario(body.usuario);
    const senha = String(body.senha ?? "");
    const emailInformado = String(body.email ?? "").trim().toLowerCase();
    const perfil = (body.perfil ?? {}) as Record<string, unknown>;

    if (!nome) return json(400, { error: "Informe o nome." });
    if (!/^[a-z0-9._-]{3,40}$/.test(usuario))
      return json(400, { error: "Usuário deve ter de 3 a 40 caracteres: letras, números, ponto, hífen ou sublinhado." });
    if (senha.length < 6) return json(400, { error: "A senha precisa ter pelo menos 6 caracteres." });

    const { data: existente } = await admin.from("profiles").select("id").ilike("usuario", usuario).maybeSingle();
    if (existente) return json(409, { error: "Este nome de usuário já está em uso." });

    // Sem e-mail real, usa um endereço interno só para o login (o funcionário entra pelo usuário)
    const email = emailInformado || `${usuario}@${DOMINIO_INTERNO}`;

    const { data: criado, error: createError } = await admin.auth.admin.createUser({
      email, password: senha, email_confirm: true, user_metadata: { nome },
    });
    if (createError || !criado.user) {
      const msg = /already|registered|exists/i.test(createError?.message ?? "")
        ? "Já existe uma conta com este e-mail."
        : createError?.message ?? "Não foi possível criar a conta.";
      return json(400, { error: msg });
    }
    const id = criado.user.id;

    // O gatilho handle_new_user cria o perfil; completamos os dados
    const { error: perfilError } = await admin.from("profiles").update({
      nome,
      usuario,
      email,
      cpf: perfil.cpf || null,
      telefone: perfil.telefone || null,
      funcao: perfil.funcao || "Vigilante",
      dados_pagamento: perfil.dados_pagamento || null,
      valor_diaria: Number(perfil.valor_diaria) || 0,
      salario_mensal: Number(perfil.salario_mensal) || 0,
      valor_extra: Number(perfil.valor_extra) || 0,
    }).eq("id", id);
    const { error: roleError } = perfilError
      ? { error: null }
      : await admin.from("user_roles").insert({ user_id: id, role: "funcionario" });

    if (perfilError || roleError) {
      await admin.auth.admin.deleteUser(id); // desfaz para não deixar conta pela metade
      return json(500, { error: (perfilError ?? roleError)!.message });
    }
    return json(200, { id, usuario });
  }

  if (body.action === "redefinir_senha") {
    const userId = String(body.user_id ?? "");
    const senha = String(body.senha ?? "");
    if (!userId) return json(400, { error: "Funcionário não informado." });
    if (senha.length < 6) return json(400, { error: "A senha precisa ter pelo menos 6 caracteres." });
    const { error } = await admin.auth.admin.updateUserById(userId, { password: senha });
    if (error) return json(400, { error: /not found/i.test(error.message) ? "Este funcionário não tem acesso ao app." : error.message });
    return json(200, { ok: true });
  }

  return json(400, { error: "Ação desconhecida." });
});
