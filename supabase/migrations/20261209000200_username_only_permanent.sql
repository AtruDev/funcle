-- Só contas permanentes (com Google) escolhem username: anônimas não ocupam nomes.
drop policy "cada um edita o próprio perfil" on public.profiles;

create policy "cada um edita o próprio perfil, se não for anônimo"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );
