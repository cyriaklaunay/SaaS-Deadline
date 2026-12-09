-- TEST D'ISOLATION ENTRE COMPTES — à coller dans Supabase > SQL Editor puis « Run ».
-- Il crée une échéance de test, puis se fait passer pour un AUTRE utilisateur et vérifie
-- qu'il ne voit, ne modifie, ne supprime et ne renouvelle rien. Tout est annulé à la fin (rollback) :
-- vos données ne sont pas modifiées.
-- Résultat attendu : le message « OK : isolation vérifiée » dans l'onglet Results/Messages.
-- Si une ligne commence par « ECHEC », copiez-la-moi.
-- Prérequis : avoir au moins un compte (le vôtre) et avoir exécuté migration-v5.sql.

begin;

do $$
declare
  proprio uuid;
  autre uuid := gen_random_uuid();   -- un utilisateur qui n'existe pas : l'« intrus »
  elt uuid;
  n int;
begin
  select id into proprio from auth.users order by created_at limit 1;
  if proprio is null then raise exception 'Créez d''abord un compte Deadline.'; end if;

  insert into public.elements (user_id, nom) values (proprio, '__test_isolation__') returning id into elt;
  insert into public.renouvellements (element_id, user_id, nouvelle_echeance) values (elt, proprio, current_date);
  insert into public.reglages (user_id) values (proprio) on conflict do nothing;

  -- Contrôle positif : le propriétaire voit bien sa ligne (sinon le test ne prouverait rien).
  perform set_config('request.jwt.claims', json_build_object('sub', proprio, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.elements where id = elt;
  if n <> 1 then raise exception 'ECHEC : le propriétaire ne voit pas sa propre ligne (%).', n; end if;
  reset role;

  -- Maintenant on se fait passer pour l'intrus.
  perform set_config('request.jwt.claims', json_build_object('sub', autre, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.elements;
  if n <> 0 then raise exception 'ECHEC : un autre utilisateur voit % échéance(s).', n; end if;

  select count(*) into n from public.renouvellements;
  if n <> 0 then raise exception 'ECHEC : un autre utilisateur voit % renouvellement(s).', n; end if;

  select count(*) into n from public.reglages;
  if n <> 0 then raise exception 'ECHEC : un autre utilisateur voit % réglage(s).', n; end if;

  select count(*) into n from public.rappels_envoyes;
  if n <> 0 then raise exception 'ECHEC : un autre utilisateur voit % rappel(s) envoyé(s).', n; end if;

  select count(*) into n from storage.objects where bucket_id = 'documents';
  if n <> 0 then raise exception 'ECHEC : un autre utilisateur voit % document(s).', n; end if;

  update public.elements set nom = 'piraté' where id = elt;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'ECHEC : un autre utilisateur a pu modifier une échéance.'; end if;

  delete from public.elements where id = elt;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'ECHEC : un autre utilisateur a pu supprimer une échéance.'; end if;

  begin
    insert into public.elements (user_id, nom) values (proprio, 'intrus');
    raise exception 'ECHEC : un autre utilisateur a pu créer une échéance au nom d''un autre.';
  exception when insufficient_privilege or check_violation then
    null; -- attendu : refusé par les règles de sécurité
  end;

  begin
    perform public.renouveler_element(elt, current_date + 365);
    raise exception 'ECHEC : un autre utilisateur a pu renouveler l''échéance d''un autre.';
  exception when sqlstate 'P0002' then
    null; -- attendu : « Échéance introuvable »
  end;

  reset role;
  raise notice 'OK : isolation vérifiée (11 contrôles).';
end
$$;

rollback;
