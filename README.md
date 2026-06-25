# bodas-workers-serverless

Worker Lambda para moderación asíncrona de fotos de bodas.

## Arquitectura del flujo

```
Invitado
  │
  ▼
S3 (Object Created)
  │  evento nativo S3
  ▼
EventBridge (regla "foto-subida")
  │  wrapper EventBridge → SQS
  ▼
SQS (cola principal + DLQ)
  │  batch de Records
  ▼
Lambda (src/app.ts)
  ├─► Rekognition  →  APPROVED / REJECTED
  ├─► Secrets Manager  →  webhook secret (X-Webhook-Secret)
  └─► Webhook Spring Boot  →  POST /api/v1/webhooks/moderation
```

## Variables de entorno requeridas

| Variable       | Descripción                                                  |
|----------------|--------------------------------------------------------------|
| `SECRET_NAME`  | Nombre/ARN del secreto en Secrets Manager con el secreto del webhook (X-Webhook-Secret) |
| `WEBHOOK_URL`  | URL completa del endpoint del backend Spring Boot            |

## Estructura del secreto en Secrets Manager

Texto plano o JSON con la contraseña del webhook:

```json
{
  "webhookSecret": "LA_CONTRASENIA_DE_LA_BOVEDA"
}
```

## Payload del webhook (Spring Boot)

```http
POST /api/v1/webhooks/moderation
X-Webhook-Secret: <secreto de la bóveda>
Content-Type: application/json

{
  "s3Key": "uploads/.../foto.jpg",
  "isApproved": true,
  "reason": "Approved by Rekognition"
}
```

## Manejo de errores y DLQ

Si Rekognition o el webhook fallan, la Lambda lanza un error intencionalmente.
SQS reintentará el mensaje según la política configurada (`maxReceiveCount`).
Tras los reintentos, el mensaje pasa automáticamente a la **Dead Letter Queue (DLQ)**
para inspección manual sin perder la foto.

## Instalación local

```bash
npm install
```

## Despliegue

Este proyecto está pensado para desplegarse con **AWS SAM** o **Serverless Framework**.
La función requiere los siguientes permisos IAM:
- `rekognition:DetectModerationLabels`
- `secretsmanager:GetSecretValue`
- `sqs:ReceiveMessage`, `sqs:DeleteMessage`, `sqs:GetQueueAttributes`
- `s3:GetObject` (sobre el bucket de fotos)



### despliegue local
```bash
sam deploy --config-env dev --profile bodas-dev
```

### Invocación local

```bash
sam local invoke ModerationWorkerFunction -e events/foto-subida.json -n env.json --profile bodas-dev
```
