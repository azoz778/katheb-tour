.PHONY: validate smoke

validate:
	python3 scripts/validate_tour.py

# Headless-browser smoke test for /?q=mobile&view=foyer (local / CI only).
# The Playwright Chromium download is skipped when a browser override is given
# (KATHEB_SMOKE_CHROMIUM or KATHEB_SMOKE_CDP_URL); see README.
smoke: node_modules/.package-lock.json
	@if [ -z "$$KATHEB_SMOKE_CHROMIUM$$KATHEB_SMOKE_CDP_URL" ]; then npx playwright install chromium; fi
	node scripts/smoke_mobile_foyer.mjs

node_modules/.package-lock.json: package.json package-lock.json
	npm ci
	@touch $@
