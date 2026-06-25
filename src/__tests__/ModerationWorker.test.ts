import { ModerationWorker } from "../orchestrator/ModerationWorker.js";
import type { SQSEvent } from "aws-lambda";
import type { IModerationService, INotificationService } from "../interfaces/index.js";

function mockModerationService(result?: {
  isApproved: boolean;
  reason: string;
}): jest.Mocked<IModerationService> {
  return {
    moderate: jest.fn().mockResolvedValue(
      result ?? { isApproved: true, reason: "Approved by Rekognition" },
    ),
  };
}

function mockNotificationService(): jest.Mocked<INotificationService> {
  return {
    notify: jest.fn().mockResolvedValue(undefined),
  };
}

function sqsEvent(body: unknown): SQSEvent {
  return {
    Records: [
      {
        messageId: "msg-1",
        receiptHandle: "rh-1",
        body: typeof body === "string" ? body : JSON.stringify(body),
        attributes: {
          ApproximateReceiveCount: "1",
          SentTimestamp: "123",
          SenderId: "AID",
          ApproximateFirstReceiveTimestamp: "123",
        },
        messageAttributes: {},
        md5OfBody: "abc",
        eventSource: "aws:sqs",
        eventSourceARN: "arn:aws:sqs:us-east-1:000:queue",
        awsRegion: "us-east-1",
      },
    ],
  };
}

describe("ModerationWorker", () => {
  it("procesa un mensaje SQS válido de principio a fin", async () => {
    const moderation = mockModerationService();
    const notification = mockNotificationService();
    const worker = new ModerationWorker(moderation, notification);

    const event = sqsEvent({
      detail: {
        bucket: { name: "fotos-bucket" },
        object: { key: "uploads/foto.jpg" },
      },
    });

    await worker.process(event);

    expect(moderation.moderate).toHaveBeenCalledWith(
      "fotos-bucket",
      "uploads/foto.jpg",
    );
    expect(notification.notify).toHaveBeenCalledWith(
      "uploads/foto.jpg",
      true,
      "Approved by Rekognition",
    );
  });

  it("lanza error con JSON malformado en el body del SQS", async () => {
    const moderation = mockModerationService();
    const notification = mockNotificationService();
    const worker = new ModerationWorker(moderation, notification);

    const event = sqsEvent("not-json");

    await expect(worker.process(event)).rejects.toThrow(
      'No se pudo parsear el body del mensaje SQS (messageId=msg-1)',
    );
    expect(moderation.moderate).not.toHaveBeenCalled();
    expect(notification.notify).not.toHaveBeenCalled();
  });

  it("lanza error si faltan bucket o key en el evento", async () => {
    const moderation = mockModerationService();
    const notification = mockNotificationService();
    const worker = new ModerationWorker(moderation, notification);

    const event = sqsEvent({ detail: {} });

    await expect(worker.process(event)).rejects.toThrow(
      "Evento de EventBridge malformado",
    );
    expect(moderation.moderate).not.toHaveBeenCalled();
    expect(notification.notify).not.toHaveBeenCalled();
  });

  it("propaga error de moderación", async () => {
    const moderation = mockModerationService();
    moderation.moderate.mockRejectedValue(new Error("Rekognition failure"));
    const notification = mockNotificationService();
    const worker = new ModerationWorker(moderation, notification);

    const event = sqsEvent({
      detail: {
        bucket: { name: "fotos-bucket" },
        object: { key: "uploads/foto.jpg" },
      },
    });

    await expect(worker.process(event)).rejects.toThrow("Rekognition failure");
    expect(notification.notify).not.toHaveBeenCalled();
  });

  it("propaga error de notificación", async () => {
    const moderation = mockModerationService();
    const notification = mockNotificationService();
    notification.notify.mockRejectedValue(new Error("Webhook failure"));
    const worker = new ModerationWorker(moderation, notification);

    const event = sqsEvent({
      detail: {
        bucket: { name: "fotos-bucket" },
        object: { key: "uploads/foto.jpg" },
      },
    });

    await expect(worker.process(event)).rejects.toThrow("Webhook failure");
    expect(moderation.moderate).toHaveBeenCalledTimes(1);
    expect(notification.notify).toHaveBeenCalledTimes(1);
  });
});
