-- A submit-guess publicada já usa a versão com p_expected_hint_cost.
drop function public.record_attempt(uuid, uuid, text, boolean, real, smallint, smallint, smallint);
