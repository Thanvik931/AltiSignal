.PHONY: help dev build test-backend test-frontend lint migrate seed clean

COMPOSE ?= docker compose

help: ## Show available make targets
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

dev: ## Start all services with Docker Compose
	$(COMPOSE) up

build: ## Build all Docker images
	$(COMPOSE) build

migrate: ## Run Django database migrations
	$(COMPOSE) exec backend python manage.py migrate

seed: ## Seed database with synthetic Hyderabad corridor data
	$(COMPOSE) exec backend python manage.py seed_data --count 500

test-backend: ## Run backend pytest suite
	$(COMPOSE) exec backend pytest --tb=short

test-frontend: ## Run frontend Playwright E2E tests
	cd frontend && pnpm exec playwright test

lint: ## Run frontend lint/typecheck and Django system checks
	cd frontend && pnpm lint && pnpm tsc --noEmit
	$(COMPOSE) exec backend python manage.py check

clean: ## Stop containers, remove volumes, and clean caches
	$(COMPOSE) down -v --remove-orphans
	rm -rf frontend/.next frontend/playwright-report frontend/test-results backend/.pytest_cache
	find backend -type d -name __pycache__ -exec rm -rf {} +
