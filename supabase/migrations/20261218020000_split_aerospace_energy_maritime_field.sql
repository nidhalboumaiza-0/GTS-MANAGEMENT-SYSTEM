-- Split aerospace_energy_maritime into aerospace, energy, and transport_logistics_maritime

do $$
declare
  v_old_id uuid;
  v_aerospace_id uuid;
  v_energy_id uuid;
  v_transport_id uuid;
begin
  select id into v_old_id
  from public.study_fields
  where code = 'aerospace_energy_maritime';

  -- Shift existing fields after sort_order 7 to keep a clean 1..37 order
  update public.study_fields
  set sort_order = sort_order + 2
  where sort_order >= 8
    and code not in ('aerospace', 'energy', 'transport_logistics_maritime');

  insert into public.study_fields (code, name_fr, name_en, name_ar, sort_order, is_active)
  values
    ('aerospace', 'Aérospatial', 'Aerospace', 'هندسة الطيران والفضاء', 7, true),
    ('energy', 'Énergie', 'Energy', 'الطاقة', 8, true),
    ('transport_logistics_maritime', 'Transport, logistique et maritime', 'Transport, Logistics & Maritime', 'النقل واللوجستيك والبحار', 9, true)
  on conflict (code) do update
    set name_fr = excluded.name_fr,
        name_en = excluded.name_en,
        name_ar = excluded.name_ar,
        sort_order = excluded.sort_order,
        is_active = excluded.is_active;

  select id into v_aerospace_id from public.study_fields where code = 'aerospace';
  select id into v_energy_id from public.study_fields where code = 'energy';
  select id into v_transport_id from public.study_fields where code = 'transport_logistics_maritime';

  update public.study_field_aliases
  set study_field_id = v_aerospace_id
  where label in ('Aerospace', 'Aerospace Engineering');

  update public.study_field_aliases
  set study_field_id = v_energy_id
  where label in (
    'Energy',
    'Energy Engineering',
    'Energy Sciences',
    'Energy Transition and Science and Engineering',
    'Renewable Energy',
    'Petroleum Engineering'
  );

  update public.study_field_aliases
  set study_field_id = v_transport_id
  where label in (
    'Marine Engineering',
    'Marine Sciences',
    'Maritime Studies',
    'Maritime Transport and Navigation',
    'Maritime-Port Engineering',
    'Navigation',
    'Port Management and Logistics',
    'Transport',
    'Transport Sciences',
    'Logistics',
    'Industrial Logistics'
  );

  if v_old_id is not null then
    -- Remap any university_study_fields rows using their source_label alias, or remove old link so re-import populates all split fields
    delete from public.university_study_fields
    where study_field_id = v_old_id;

    update public.university_programs
    set study_field_id = null
    where study_field_id = v_old_id;

    update public.students
    set desired_study_field_id = null
    where desired_study_field_id = v_old_id;

    delete from public.study_fields
    where id = v_old_id;
  end if;
end $$;
