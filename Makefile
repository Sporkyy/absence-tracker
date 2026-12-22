# Local maintainer tooling; no hosted CI

# npm's hidden lockfile marks a finished install
NODE_MODULES := node_modules/.package-lock.json

.PHONY: setup bootstrap dev build test test-e2e lint lint-md format format-md check deploy clean

# Install npm dependencies for development, testing, linting, and formatting
setup: $(NODE_MODULES)

# Set up a fresh clone under the same target name used by sibling repos
bootstrap: setup

dev: $(NODE_MODULES)
	npm run dev

build: $(NODE_MODULES)
	npm run build

test: $(NODE_MODULES)
	npm test

test-e2e: $(NODE_MODULES)
	npm run test:e2e

lint: $(NODE_MODULES)
	npm run lint

lint-md: $(NODE_MODULES)
	npm run lint:md

format: $(NODE_MODULES)
	npm run format

format-md: $(NODE_MODULES)
	npm run format:md

check: $(NODE_MODULES)
	npm run check

deploy: $(NODE_MODULES)
	npm run deploy

$(NODE_MODULES): package-lock.json package.json
	npm install
	touch $@

clean:
	rm -rf node_modules dist playwright-report test-results
