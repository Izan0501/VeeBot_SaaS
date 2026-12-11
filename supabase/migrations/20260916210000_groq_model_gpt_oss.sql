-- Migración 18 · El modelo de Groq de la migración 17 está retirado (ADR-15)
--
-- La 17 activó `llama-3.3-70b-versatile` porque era el que traía el seed de la app con Mongo. Con la
-- `GROQ_API_KEY` cargada, la API responde `model_not_found`: la key da acceso a 13 modelos y ninguno es
-- de Meta salvo los `llama-prompt-guard`. Verificado llamando al endpoint, no leyendo documentación.
--
-- Reemplazo: `openai/gpt-oss-120b`, el más capaz de la key (131k de contexto), con `json_object` y
-- `json_schema` estricto probados en vivo. Alternativa si pesa la cuota de tokens: `qwen/qwen3.8-27b`,
-- 3× más eficiente (254 tokens por llamada contra 506–732), y es un UPDATE de esta misma tabla.
--
-- Se versiona en vez de hacer UPDATE en su lugar por lo mismo que en la 17: `versus_ai` cachea por
-- `prompt_template_id` y `candidate_analyses` lo referencia con FK RESTRICT, así que cambiar el modelo
-- de una fila viva atribuiría resultados al modelo equivocado.
--
-- Notas: memory/02-Decisiones/ADR_15_Proveedor_IA_Multi.md · memory/05-Modelo-Datos/IA/Tabla_Prompt_Templates.md

-- Versión nueva por cada feature que hoy apunta a Groq, copiando prompt, esquema y parámetros.
insert into platform.prompt_templates
  (feature, version, provider, model, system_prompt, user_prompt_template,
   temperature, max_output_tokens, response_schema, is_active)
select actual.feature,
       (select max(x.version) + 1 from platform.prompt_templates x where x.feature = actual.feature),
       'groq',
       'openai/gpt-oss-120b',
       actual.system_prompt,
       actual.user_prompt_template,
       actual.temperature,
       actual.max_output_tokens,
       actual.response_schema,
       false
  from platform.prompt_templates actual
 where actual.is_active
   and actual.provider = 'groq'
    on conflict on constraint prompt_templates_feature_version_key do nothing;

-- Un solo activo por feature (índice único parcial): primero se baja el que apunta al modelo retirado.
update platform.prompt_templates
   set is_active = false
 where is_active
   and provider = 'groq'
   and model = 'llama-3.3-70b-versatile';

update platform.prompt_templates p
   set is_active = true
 where p.model = 'openai/gpt-oss-120b'
   and p.version = (select max(x.version) from platform.prompt_templates x where x.feature = p.feature);
