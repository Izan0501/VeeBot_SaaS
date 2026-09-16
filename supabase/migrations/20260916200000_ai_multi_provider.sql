-- Migración 17 · Proveedor de IA por feature (ADR-15)
--
-- La cuota gratuita de `gemini-2.5-flash` es de 20 requests por día, así que el scoring de un lote de
-- CVs se clavaba y ningún backoff lo arregla. Esta migración:
--   1. agrega `provider` a platform.prompt_templates, para elegir proveedor por feature sin tocar código;
--   2. deja el scoring en `gemini-3.5-flash-lite` (~1.000 req/día: los 100 CVs entran en una tanda).
--      Ojo con el ID: `gemini-2.5-flash-lite` está retirado y la API responde 404 aunque siga apareciendo
--      en ListModels. Google indica usar `gemini-3.5-flash-lite`, verificado con una llamada real;
--   3. manda las tres features conversacionales a Groq (`llama-3.3-70b-versatile`), que tiene su propia
--      cuota y rinde mejor por llamada, pero cuyo tope de 100k tokens/día no sirve para el scoring masivo.
--
-- Los prompts, esquemas y temperaturas NO cambian: se copian a una versión nueva. Se versiona en vez de
-- hacer UPDATE porque candidate_analyses.prompt_template_id es FK RESTRICT (queda la trazabilidad de qué
-- plantilla produjo cada análisis) y porque así la caché de versus se invalida sola.
--
-- Notas: memory/02-Decisiones/ADR_15_Proveedor_IA_Multi.md · memory/05-Modelo-Datos/IA/Tabla_Prompt_Templates.md

alter table platform.prompt_templates
  add column if not exists provider text not null default 'google';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'prompt_templates_provider_valid'
  ) then
    alter table platform.prompt_templates
      add constraint prompt_templates_provider_valid check (provider in ('google', 'groq'));
  end if;
end
$$;

comment on column platform.prompt_templates.provider is
  'Proveedor preferido (google|groq). Es una preferencia: si está saturado o sin clave, el router usa el otro y lo registra en ai_requests.provider (ADR-15).';

-- El seed ya traía el prompt legacy de la app con Mongo (cv_scoring v1, inactivo), que era de Groq.
update platform.prompt_templates
   set provider = 'groq'
 where model like 'llama-%';

-- Versión nueva por feature, copiando prompt, esquema y parámetros del activo actual.
insert into platform.prompt_templates
  (feature, version, provider, model, system_prompt, user_prompt_template,
   temperature, max_output_tokens, response_schema, is_active)
select actual.feature,
       (select max(x.version) + 1 from platform.prompt_templates x where x.feature = actual.feature),
       nuevo.provider,
       nuevo.model,
       actual.system_prompt,
       actual.user_prompt_template,
       actual.temperature,
       actual.max_output_tokens,
       actual.response_schema,
       false
  from platform.prompt_templates actual
  join (values
          ('cv_scoring',          'google', 'gemini-3.5-flash-lite'),
          ('versus',              'groq',   'llama-3.3-70b-versatile'),
          ('digital_twin',        'groq',   'llama-3.3-70b-versatile'),
          ('dashboard_assistant', 'groq',   'llama-3.3-70b-versatile')
       ) as nuevo(feature, provider, model)
    on nuevo.feature::public.ai_feature = actual.feature
 where actual.is_active
    on conflict on constraint prompt_templates_feature_version_key do nothing;

-- Un solo activo por feature (índice único parcial): primero se baja el anterior.
update platform.prompt_templates set is_active = false where is_active;

update platform.prompt_templates p
   set is_active = true
 where p.feature in ('cv_scoring', 'versus', 'digital_twin', 'dashboard_assistant')
   and p.version = (select max(x.version) from platform.prompt_templates x where x.feature = p.feature);
