-- Starting looks that resemble Taher and Dua, in April's own pixel style.
-- Only profiles still wearing the original defaults are changed; anything either of you picked is left alone.
-- The avatar painter and the wardrobe unlocks live in the app; avatar_config stays free-form jsonb.

update public.profiles
   set avatar_config = '{"skin":"#E5B88F","hairStyle":"curly","hair":"#2b1d18","shirt":"#2f3a56","beard":"full","mustache":true,"outfit":"stripes","accessory":"none"}'::jsonb
 where is_owner
   and avatar_config = '{"skin":"#F2C9A0","hairStyle":"short","hair":"#3A2A22","shirt":"#7FB7D9"}'::jsonb;

update public.profiles
   set avatar_config = '{"skin":"#E8B98F","hairStyle":"curlyLong","hair":"#6b4a35","shirt":"#7c8a54","beard":"none","mustache":false,"outfit":"cardigan","accessory":"flower"}'::jsonb
 where not is_owner
   and avatar_config = '{"skin":"#E8B98F","hairStyle":"long","hair":"#5B3A2E","shirt":"#F2A7B8"}'::jsonb;

-- Future signups get the same starting looks.
create or replace function public.avatar_look_for(p_owner boolean)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_owner
    then '{"skin":"#E5B88F","hairStyle":"curly","hair":"#2b1d18","shirt":"#2f3a56","beard":"full","mustache":true,"outfit":"stripes","accessory":"none"}'::jsonb
    else '{"skin":"#E8B98F","hairStyle":"curlyLong","hair":"#6b4a35","shirt":"#7c8a54","beard":"none","mustache":false,"outfit":"cardigan","accessory":"flower"}'::jsonb
  end;
$$;
