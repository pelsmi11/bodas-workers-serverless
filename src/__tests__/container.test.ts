import axios from "axios";
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import type { Context, SQSEvent } from "aws-lambda";
import { createHandler } from "../container.js";

const ENV_BAK = { ...process.env };

beforeEach(() => {
  process.env.PARAMETER_NAME = "/test/webhook";
  process.env.WEBHOOK_URL = "https://example.com/webhook";
});

afterEach(() => {
  process.env = { ...ENV_BAK };
  jest.restoreAllMocks();
});

function sqsEvent(bucket: string, key: string): SQSEvent {
  return {
    Records: [
      { body: JSON.stringify({ detail: { bucket: { name: bucket }, object: { key } } }) },
    ],
  } as unknown as SQSEvent;
}

describe("createHandler", () => {
  it("por defecto lee el secreto del webhook desde SSM Parameter Store", async () => {
    const send = jest
      .spyOn(SSMClient.prototype, "send")
      .mockResolvedValue({ Parameter: { Value: "ssm-secret" } } as never);
    const post = jest.spyOn(axios, "post").mockResolvedValue({ status: 200 } as never);
    const moderationService = {
      moderate: jest.fn().mockResolvedValue({ isApproved: true, reason: "ok" }),
    };

    const handler = createHandler({ moderationService });
    await handler(sqsEvent("bucket", "uploads/a.jpg"), {} as Context, () => undefined);

    const command = send.mock.calls[0][0] as GetParameterCommand;
    expect(command.input).toEqual({ Name: "/test/webhook", WithDecryption: true });
    expect(post).toHaveBeenCalledWith(
      "https://example.com/webhook",
      { s3Key: "uploads/a.jpg", isApproved: true, reason: "ok" },
      expect.objectContaining({
        headers: expect.objectContaining({ "X-Webhook-Secret": "ssm-secret" }),
      }),
    );
  });
});
