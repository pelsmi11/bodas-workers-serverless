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

async function expectFailed(worker: ModerationWorker, event: SQSEvent, message: string) {
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(worker.process(event)).resolves.toEqual({
    batchItemFailures: [{ itemIdentifier: "msg-1" }],
  });
  expect(consoleError.mock.calls[0][1].message).toContain(message);
}

describe("ModerationWorker", () => {
  afterEach(() => jest.restoreAllMocks());

  it("un mensaje fallido no arrastra al resto del lote", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const moderation = mockModerationService();
    const notification = mockNotificationService();
    const worker = new ModerationWorker(moderation, notification);
    const good = (id: string) => ({
      ...sqsEvent({ detail: { bucket: { name: "b" }, object: { key: `uploads/${id}.jpg` } } }).Records[0],
      messageId: id,
    });
    const bad = { ...sqsEvent("not-json").Records[0], messageId: "bad" };

    await expect(worker.process({ Records: [good("a"), bad, good("c")] })).resolves.toEqual({
      batchItemFailures: [{ itemIdentifier: "bad" }],
    });
    expect(notification.notify).toHaveBeenCalledTimes(2);
  });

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

  it("devuelve como fallido un mensaje con JSON malformado en el body del SQS", async () => {
    const moderation = mockModerationService();
    const notification = mockNotificationService();
    const worker = new ModerationWorker(moderation, notification);

    const event = sqsEvent("not-json");

    await expectFailed(worker, event, 'No se pudo parsear el body del mensaje SQS (messageId=msg-1)');
    expect(moderation.moderate).not.toHaveBeenCalled();
    expect(notification.notify).not.toHaveBeenCalled();
  });

  it("devuelve como fallido un mensaje si faltan bucket o key en el evento", async () => {
    const moderation = mockModerationService();
    const notification = mockNotificationService();
    const worker = new ModerationWorker(moderation, notification);

    const event = sqsEvent({ detail: {} });

    await expectFailed(worker, event, "Evento de EventBridge malformado");
    expect(moderation.moderate).not.toHaveBeenCalled();
    expect(notification.notify).not.toHaveBeenCalled();
  });

  it("devuelve como fallido un error de moderación", async () => {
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

    await expectFailed(worker, event, "Rekognition failure");
    expect(notification.notify).not.toHaveBeenCalled();
  });

  it("devuelve como fallido un error de notificación", async () => {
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

    await expectFailed(worker, event, "Webhook failure");
    expect(moderation.moderate).toHaveBeenCalledTimes(1);
    expect(notification.notify).toHaveBeenCalledTimes(1);
  });
});
