# Arranque del entorno completo con un solo comando.
#
#   make up     → OrbStack + Supabase (12 contenedores) + server y worker: 14 en el grupo veebot_saas
#   make front  → Vite en el host (http://localhost:5173)
#   make logs   → logs del backend
#   make down   → detiene server y worker (deja Supabase en pie)
#   make stop   → detiene TODO, incluido Supabase
#
# El frontend no corre en Docker a propósito: ver memory/01-Proyecto/Stack_Tecnologico.md
.PHONY: up front logs down stop test status

up:
	@orb start >/dev/null 2>&1 || true
	@supabase status >/dev/null 2>&1 || supabase start
	@docker compose up -d server worker
	@printf '\nAPI:      http://127.0.0.1:8000\nStudio:   http://127.0.0.1:54323\nFrontend: make front\n'

front:
	@cd client && npm run dev

logs:
	@docker compose logs -f server worker

# Solo el backend: Supabase sigue corriendo
down:
	@docker compose stop server worker && docker compose rm -f server worker

# Todo, incluido Supabase
stop:
	@docker compose stop server worker && docker compose rm -f server worker
	@supabase stop

test:
	@cd server && venv/bin/python -m pytest -q

status:
	@docker compose ps
	@supabase status 2>/dev/null | head -3
