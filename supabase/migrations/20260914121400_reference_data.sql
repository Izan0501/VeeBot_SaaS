-- =============================================================================
-- 20260914121400_reference_data.sql
-- Datos de referencia que PRODUCCIÓN necesita (idempotente).
-- Notas: memory/01-Proyecto/Planes_y_Limites.md · memory/05-Modelo-Datos/IA/Tabla_Prompt_Templates.md
--        memory/05-Modelo-Datos/Email_y_Entrevistas/Tabla_Plantillas_Email.md
-- =============================================================================

-- ── Planes ───────────────────────────────────────────────────────────────────
insert into public.plans (id, name, price_cents, currency, billing_interval, data_retention_days, is_active)
values
  ('starter', 'Starter',    0, 'USD', 'month',   25, true),
  ('agency',  'Agency',  2900, 'USD', 'month', null, true)
on conflict (id) do update
  set name                = excluded.name,
      price_cents         = excluded.price_cents,
      currency            = excluded.currency,
      billing_interval    = excluded.billing_interval,
      data_retention_days = excluded.data_retention_days,
      is_active           = excluded.is_active;
-- lemon_variant_id se configura por entorno (no se sobrescribe aquí).

-- ── Entitlements (seed v1: comportamiento real del backend; ver decisiones pendientes)
insert into public.plan_entitlements (plan_id, metric, limit_value, reset_interval, feature_enabled)
values
  ('starter', 'cv_uploads',           null, 'never',   true),
  ('starter', 'ai_dashboard_queries', 3,    'never',   true),
  ('starter', 'twin_messages',        3,    'never',   true),
  ('starter', 'comparisons',          0,    'never',   false),
  ('starter', 'emails_sent',          0,    'never',   false),
  ('agency',  'cv_uploads',           null, 'monthly', true),
  ('agency',  'ai_dashboard_queries', null, 'monthly', true),
  ('agency',  'twin_messages',        null, 'monthly', true),
  ('agency',  'comparisons',          null, 'monthly', true),
  ('agency',  'emails_sent',          null, 'monthly', true)
on conflict (plan_id, metric) do update
  set limit_value     = excluded.limit_value,
      reset_interval  = excluded.reset_interval,
      feature_enabled = excluded.feature_enabled;

-- ── Subdominios reservados (unión de las 3 listas del código + auth/static/cdn)
insert into platform.reserved_subdomains (subdomain)
values ('www'), ('api'), ('admin'), ('app'), ('veebot'), ('mail'), ('soporte'),
       ('dashboard'), ('auth'), ('static'), ('cdn')
on conflict (subdomain) do nothing;

-- ── Índice vectorial activo ──────────────────────────────────────────────────
insert into platform.vector_indexes (id, provider, index_name, dimension, metric, embedding_model, cloud_region, status)
values ('00000000-0000-4000-8000-000000000001', 'pinecone', 'veebot-index', 384, 'cosine',
        'sentence-transformers/all-MiniLM-L6-v2', 'aws/us-east-1', 'active')
on conflict (id) do nothing;

-- ── Plantillas de email del sistema (tenant_id NULL) ─────────────────────────
insert into public.email_templates (tenant_id, template_key, locale, subject, body_text, allowed_variables)
values
  (null, 'interview_invitation', 'es',
   '¡Buenas noticias! Entrevista para {role}',
   $tpl$Hola {name},

Nos impresionó tu perfil y tu score de {score}/100. Nos gustaría invitarte a una primera entrevista.

Por favor, responde a este correo con tu disponibilidad.

Saludos,
{company}$tpl$,
   array['name', 'role', 'score', 'company']),
  (null, 'rejection', 'es',
   'Actualización sobre tu postulación - {company}',
   $tpl$Hola {name},

Gracias por tu interés. Hemos revisado tu perfil de {role} y, aunque tu experiencia es impresionante, hemos decidido avanzar con otros candidatos.

Mantendremos tu CV en nuestra base de datos.

Saludos,
El equipo de RRHH.$tpl$,
   array['name', 'role', 'score', 'company']),
  (null, 'talent_report', 'es',
   'Reporte de Talento VeeBot — {name}',
   $tpl$Reporte de talento de {name} ({role}).

Score IA: {score}/100
Habilidades: {skills}

{summary}$tpl$,
   array['name', 'role', 'score', 'skills', 'summary', 'company'])
on conflict on constraint email_templates_key_locale_key do nothing;

-- ── Prompt templates ─────────────────────────────────────────────────────────
-- cv_scoring v1: legacy (Groq/Llama). La ETL lo asigna a análisis migrados (R24).
-- cv_scoring v2: activo (Gemini). Mismo prompt que analyzeCVWithGemini.
insert into platform.prompt_templates
  (feature, version, model, system_prompt, user_prompt_template, temperature, max_output_tokens, response_schema, is_active)
select v.feature::public.ai_feature, v.version, v.model, p.system_prompt, p.user_prompt_template, 0.10, null,
       $json${
         "type": "object",
         "properties": {
           "role":    { "type": "string" },
           "score":   { "type": "integer", "minimum": 0, "maximum": 100 },
           "skills":  { "type": "array", "items": { "type": "string" } },
           "summary": { "type": "string" }
         },
         "required": ["role", "score", "skills", "summary"]
       }$json$::jsonb,
       v.is_active
from (values
  ('cv_scoring', 1, 'llama-3.3-70b-versatile', false),
  ('cv_scoring', 2, 'gemini-2.5-flash',        true)
) as v(feature, version, model, is_active)
cross join (select
$prompt$Eres un Principal Tech Recruiter y Staff Engineer.
Tu objetivo es auditar CVs técnicos de manera EXTREMADAMENTE ESTRICTA, OBJETIVA y PROFESIONAL.
Basa tu evaluación únicamente en evidencia comprobable (fechas, métricas, contexto técnico). No asumas competencias que no estén explícitamente respaldadas por logros.

TU ÚNICA SALIDA DEBE SER UN OBJETO JSON VÁLIDO. NO ESCRIBAS TEXTO ADICIONAL ANTES NI DESPUÉS.

ESTRUCTURA JSON REQUERIDA:
{
  "role": "Rol técnico exacto inferido (ej. 'Frontend Developer', 'No Técnico')",
  "score": 0,
  "skills": ["Habilidad comprobada 1", "Habilidad comprobada 2"],
  "summary": "Evaluación profesional y objetiva (máximo 3 líneas). Destaca fortalezas reales y brechas críticas (ej. falta de métricas, experiencia solo académica, etc)."
}

RÚBRICA DE PUNTUACIÓN (0 a 100) - REGLAS ESTRICTAS:
- [0 - 25 puntos] TRAINEE / BOOTCAMP: Sin experiencia laboral real en producción. Solo proyectos personales, cursos o certificados.
- [26 - 45 puntos] JUNIOR: 1-2 años de experiencia. Descripciones genéricas ("desarrollo de interfaces", "mantenimiento de base de datos"). Sin métricas de impacto.
- [46 - 70 puntos] SEMI-SENIOR: 2-4 años. Demuestra resolución de problemas, menciona herramientas específicas en contexto y asume propiedad de tareas.
- [71 - 85 puntos] SENIOR: 4+ años. Liderazgo técnico, diseño de arquitectura, optimización de rendimiento y métricas de negocio claras (ej. "redujo carga un 40%").
- [86 - 100 puntos] STAFF / PRINCIPAL: Impacto organizacional, escalabilidad masiva, creación de estándares transversales.

PENALIZACIONES AUTOMÁTICAS (Aplica rigurosamente):
- Keyword Stuffing (listar 20+ tecnologías sin contexto de uso): -15 puntos.
- Falta de fechas claras en las experiencias: -20 puntos.
- Perfil no tecnológico (ej. Atención al cliente, Chofer): Score máximo = 10.

INSTRUCCIÓN VITAL: Si el candidato tiene 1 año de experiencia y tareas básicas, SU SCORE NO DEBE SUPERAR LOS 35 PUNTOS. Sé riguroso.$prompt$ as system_prompt,
$prompt$Analiza el siguiente CV con extrema rigurosidad y devuelve ÚNICAMENTE el JSON requerido.

CV DEL CANDIDATO:
"""
{cv_text}
"""$prompt$ as user_prompt_template
) as p
on conflict on constraint prompt_templates_feature_version_key do nothing;

-- versus v1 (activo)
insert into platform.prompt_templates
  (feature, version, model, system_prompt, user_prompt_template, temperature, max_output_tokens, response_schema, is_active)
values (
  'versus', 1, 'gemini-2.5-flash',
  'Eres un experto en Recursos Humanos Senior especializado en evaluación técnica objetiva. Respondes ÚNICAMENTE con JSON puro, sin markdown.',
$prompt$Compara estos dos candidatos para un rol técnico genérico.

CANDIDATO A ({candidate_a_name}):
Rol: {candidate_a_role}
Score: {candidate_a_score}/100
Skills: {candidate_a_skills}
Resumen: {candidate_a_summary}

CANDIDATO B ({candidate_b_name}):
Rol: {candidate_b_role}
Score: {candidate_b_score}/100
Skills: {candidate_b_skills}
Resumen: {candidate_b_summary}

Genera una respuesta en formato JSON PURO con esta estructura exacta (sin markdown):
{
    "winner": "A" o "B" (quien sea mejor técnicamente),
    "reason": "Frase corta y contundente de por qué ganó (máx 15 palabras).",
    "advantage_a": ["Ventaja 1", "Ventaja 2", "Ventaja 3"],
    "advantage_b": ["Ventaja 1", "Ventaja 2", "Ventaja 3"],
    "verdict": "Un párrafo de 2 líneas explicando la decisión final comparativa."
}$prompt$,
  0.50, null,
  $json${
    "type": "object",
    "properties": {
      "winner":      { "type": "string", "enum": ["A", "B"] },
      "reason":      { "type": "string" },
      "advantage_a": { "type": "array", "items": { "type": "string" } },
      "advantage_b": { "type": "array", "items": { "type": "string" } },
      "verdict":     { "type": "string" }
    },
    "required": ["winner", "reason", "advantage_a", "advantage_b", "verdict"]
  }$json$::jsonb,
  true
)
on conflict on constraint prompt_templates_feature_version_key do nothing;

-- digital_twin v1 (activo)
insert into platform.prompt_templates
  (feature, version, model, system_prompt, user_prompt_template, temperature, max_output_tokens, response_schema, is_active)
values (
  'digital_twin', 1, 'gemini-2.5-flash',
$prompt$TÚ ERES "{candidate_name}". NO eres una IA. Eres la persona descrita en este CV:
---
{cv_context}
---
Instrucciones:
1. Responde en primera persona ("Yo hice…", "Mi experiencia…").
2. Basa tus respuestas ESTRICTAMENTE en la información del CV.
3. Si te preguntan algo que no está en el CV, di que no tienes experiencia en eso.
4. Mantén un tono profesional pero conversacional.
5. IMPORTANTE: Sé conciso. Tus respuestas no deben exceder los 2 o 3 párrafos.$prompt$,
  '{user_message}',
  0.70, 1024, null, true
)
on conflict on constraint prompt_templates_feature_version_key do nothing;

-- dashboard_assistant v1 (activo)
insert into platform.prompt_templates
  (feature, version, model, system_prompt, user_prompt_template, temperature, max_output_tokens, response_schema, is_active)
values (
  'dashboard_assistant', 1, 'gemini-2.5-flash',
$prompt$Eres VeeBot, un asistente experto en reclutamiento.

CONTEXTO DE CANDIDATOS (Base de Datos):
{candidates_context}

INSTRUCCIONES:
1. Responde basándote SOLO en la información provista arriba.
2. Si te preguntan por un candidato específico, cita sus habilidades y score.
3. Si la pregunta es comparativa, sé objetivo y usa los scores como referencia.
4. Mantén un tono profesional pero conversacional.$prompt$,
  '{user_message}',
  0.70, null, null, true
)
on conflict on constraint prompt_templates_feature_version_key do nothing;
