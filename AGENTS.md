# AGENTS.md

## Project

Single AWS Lambda worker (`src/app.ts`) for async wedding photo moderation. Receives S3 events via EventBridge → SQS → Lambda. Uses Amazon Rekognition for content moderation and notifies a Spring Boot backend via a secure webhook.

## Commands

| Command | Action |
|---------|--------|
| `pnpm build` | `tsc` — compiles `src/` → `dist/` |
| `sam build` | Packages the application. If `esbuild` is configured in `template.yaml`, this bypasses `tsc`. |
| `pnpm lint` | `eslint .` (flat config, `eslint.config.mjs`) |
| `pnpm lint:fix` | `--fix` variant |
| `pnpm test` | `node --experimental-vm-modules node_modules/.bin/jest` (ESM) |
| `pnpm clean` | Removes `dist/` |
| `pnpm watch` | `tsc --watch` |

## Key architecture

- **Handler**: `dist/app.handler` (exported as `SQSHandler`)
- **Entrypoint**: `src/app.ts` → compiled to ESM (tsconfig `module: Node16`)
- **Event shape**: SQS → EventBridge → S3 (nested payload at `record.body.detail.bucket.name` / `record.body.detail.object.key`)
- **BatchSize**: 5 (SAM template `ModerationWorkerFunction.Events.SQSTrigger.BatchSize`)
- **Secrets**: `PARAMETER_NAME` env var (SAM param `WebhookParameterName`, e.g. `/bodas/backend/moderation-webhook`). `src/providers/ParameterStoreProvider.ts` reads the SSM SecureString with `WithDecryption: true` (plain-text value, trimmed); cached in-memory per container. IAM: `ssm:GetParameter` on that parameter ARN only — no `kms:Decrypt` needed (AWS-managed `aws/ssm` key).
- **Runtime**: `nodejs24.x` (`nodejs20.x` can no longer be created/updated since 2026-06/07).
- **Stale build trap**: `sam local invoke` / `sam deploy` prefer `.aws-sam/build/` when it exists. Delete it (or pass `-t template.yaml`) after changing code, otherwise the old bundle runs.
- **Webhook Contract**: `POST` to `WEBHOOK_URL`. 
  - **Headers**: `Content-Type: application/json` and `X-Webhook-Secret: <secret_value>`
  - **Body**: `{ s3Key: string, isApproved: boolean, reason: string }`

## Environment & Configuration (`samconfig.toml`)

This project **does not use `.env` files**. Environment variables and AWS SSM Parameters are managed via `samconfig.toml`, which acts as the environment injection layer.
- **SECURITY WARNING**: `samconfig.toml` contains production URLs and bucket names. It MUST remain in `.gitignore`.
- **Profiles**:
  - `dev`: Injects local/dev parameters (e.g., Ngrok URLs).
  - `prod`: Injects production parameters (e.g., `https://bodas.aws.pelsmi11.website/api/v1/webhooks/moderation`).

## Deploy

```bash
# Deploy to Development
sam deploy --config-env dev --profile bodas-dev

# Deploy to Production
sam deploy --config-env prod --profile bodas-dev

```

## Testing & Local Execution

* **No tests exist yet.** `pnpm test` will fail if no test files are present.
* **Test event fixture**: `events/foto-subida.json` (SQS envelope wrapping EventBridge and S3).
* **Local Invocation**:

```bash
  sam local invoke ModerationWorkerFunction -e events/foto-subida.json -n env.json --profile bodas-dev

```

* **Local Backend Networking**: When running `sam local invoke`, the Lambda executes inside a Docker container. To hit a local Spring Boot instance running on port 8080:
* Update `env.json` to use `http://host.docker.internal:8080/api/v1/webhooks/moderation` as the `WEBHOOK_URL`.
* Alternatively, use **Ngrok** (`ngrok http 8080`) and set the Ngrok HTTPS URL in `env.json` for full E2E testing mimicking cloud behavior.



## Notable quirks

* **No `type: "module"` in package.json** — ESM is configured only through tsconfig and jest flag.
* **Partial batch failure**: the worker returns `batchItemFailures`, so only failed records are retried. It depends on `FunctionResponseTypes: [ReportBatchItemFailures]` in `template.yaml`; never remove one without the other.
* **Image limits**: Rekognition only reads JPEG/PNG up to 15 MB from S3; the frontend converts and the backend enforces it.
* **DLQ Routing**: Reporting the record as failed on Rekognition or Webhook HTTP 4xx/5xx errors is required. SQS handles retries (`maxReceiveCount: 10`, ~5 min) and automatically routes unprocessable messages to the Dead Letter Queue (`ModerationDLQ`, 14-day retention, `ModerationDLQAlarm`; set the optional `AlarmEmail` parameter to be notified).
* **SAM policy delegates S3 bucket name** via `PhotosBucketName` parameter (set in `samconfig.toml` parameter_overrides).
* **No CI/CD** in this repo.
* **Lint enforces** `@typescript-eslint/no-unused-vars` with `argsIgnorePattern: "^_"`

## Add a new feature

1. Edit `src/app.ts` (only one source file).
2. Run `pnpm build` (or rely on `sam build` if using `esbuild`).
3. If changing handler signature, environment variables, or IAM permissions, update `template.yaml` and this `AGENTS.md`.

## Language Directives
* Artifacts: All code, variable names, inline comments, commit messages, and documentation artifacts MUST be written in English.
* Communication: All conversational responses, explanations, analysis, and interface interactions provided by the AI assistant MUST be in Spanish.
