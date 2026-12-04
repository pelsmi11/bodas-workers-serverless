import { SQSBatchResponse, SQSEvent, SQSRecord } from "aws-lambda";
import {
  IModerationService,
  INotificationService,
  EventBridgeEvent,
} from "../interfaces/index.js";

export class ModerationWorker {
  constructor(
    private moderationService: IModerationService,
    private notificationService: INotificationService,
  ) {}

  async process(event: SQSEvent): Promise<SQSBatchResponse> {
    const processingPromises = event.Records.map(async (record: SQSRecord) => {
      let eventBridgeEvent: EventBridgeEvent;
      try {
        eventBridgeEvent = JSON.parse(record.body);
      } catch (parseError) {
        throw new Error(
          `No se pudo parsear el body del mensaje SQS (messageId=${record.messageId}): ` +
            `${parseError instanceof Error ? parseError.message : String(parseError)}`,
          { cause: parseError },
        );
      }

      const bucket = eventBridgeEvent?.detail?.bucket?.name;
      const key = eventBridgeEvent?.detail?.object?.key;

      if (!bucket || !key) {
        throw new Error(
          `Evento de EventBridge malformado (messageId=${record.messageId}): ` +
            `no se encontró detail.bucket.name o detail.object.key. ` +
            `Body recibido: ${record.body}`,
        );
      }

      console.log(`[INFO] Procesando imagen: s3://${bucket}/${key}`);

      const { isApproved, reason } = await this.moderationService.moderate(bucket, key);

      console.log(
        `[INFO] Resultado de moderación para "${key}": isApproved=${isApproved}, reason="${reason}"`,
      );

      await this.notificationService.notify(key, isApproved, reason);

      console.log(`[INFO] Backend notificado exitosamente para "${key}"`);
    });

    const results = await Promise.allSettled(processingPromises);

    // Only failed records go back to the queue; needs ReportBatchItemFailures in template.yaml.
    const batchItemFailures = results.flatMap((result, index) => {
      if (result.status === "fulfilled") return [];
      const { messageId } = event.Records[index];
      console.error(`[ERROR] Falló el mensaje ${messageId}:`, result.reason);
      return [{ itemIdentifier: messageId }];
    });

    console.log(
      `[INFO] Lote procesado. Total: ${event.Records.length} mensaje(s), fallidos: ${batchItemFailures.length}.`,
    );

    return { batchItemFailures };
  }
}
