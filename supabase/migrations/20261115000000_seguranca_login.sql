-- ============================================================
-- Segurança do login e dos perfis
-- Rode no SQL Editor do Supabase (pode rodar mais de uma vez).
-- ============================================================

-- 1) Login por "usuário" sem expor a tabela profiles para visitantes.
--    Antes, qualquer pessoa com a chave pública conseguia listar nome, CPF,
--    telefone, PIX e salário de todos os funcionários.
CREATE OR REPLACE FUNCTION public.get_login_email(_usuario text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT email FROM public.profiles
  WHERE lower(usuario) = lower(trim(_usuario)) AND ativo
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_login_email(text) TO anon, authenticated;

DROP POLICY IF EXISTS "Anon can read profiles for login" ON public.profiles;

-- 2) Funcionário não pode alterar o próprio salário/diária/status/usuário.
--    Só o admin edita perfis (o app do funcionário não edita perfil hoje).
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

-- 3) Permite cadastrar funcionário sem conta de acesso (sem e-mail).
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- 4) Evita check-in/check-out duplicado no mesmo plantão.
CREATE UNIQUE INDEX IF NOT EXISTS checkins_escala_tipo_unique
  ON public.checkins (escala_id, tipo);
