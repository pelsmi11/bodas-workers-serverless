/**
 * Worker Lambda: Moderación de fotos de bodas
 *
 * Flujo completo:
 *   S3 (Object Created)
 *     → EventBridge (event wrapper)
 *       → SQS (batch de Records)
 *         → esta Lambda
 *
 * Por cada foto recibida en el lote:
 *   1. Extrae bucket y key del "matrioshka" de eventos (SQS → EventBridge → S3)
 *   2. Llama a Rekognition para detectar contenido inapropiado
 *   3. Notifica al backend (Spring Boot) vía webhook con el resultado
 *
 * Si Rekognition o el webhook fallan, la Lambda reporta solo ese mensaje en
 * batchItemFailures para que SQS lo recicle y, tras los reintentos, lo mueva a la DLQ.
 */

import { createHandler } from "./container.js";

export const handler = createHandler();
