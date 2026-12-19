# Copilot instructions

## Required validation

- Before committing any changes, run `pnpm check` and ensure it passes.
- Before reviewing changes, run `pnpm check` and use the results in the review.
- Do not commit or recommend committing changes with a failing `pnpm check`.

## Test coverage

- Maintain statements, lines, and functions code coverage of at least 90%.
- Branch coverage is not a target and is informational only.
- Add or update focused tests for behavior changes, especially edge cases and regressions.
- When coverage is assessed, run `pnpm test:coverage` and report when statements, lines, or functions fall below 90%.
