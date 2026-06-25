import axios from "axios";
import { WebhookNotifier } from "../services/WebhookNotifier.js";
import { SecretsProvider } from "../providers/SecretsProvider.js";

const WEBHOOK_URL_BAK = process.env.WEBHOOK_URL;
const WEBHOOK_SECRET = "test-webhook-secret";

beforeEach(() => {
  process.env.WEBHOOK_URL = "https://example.com/webhook";
});

afterEach(() => {
  process.env.WEBHOOK_URL = WEBHOOK_URL_BAK;
  jest.restoreAllMocks();
});

function createNotifier() {
  const configProvider = new SecretsProvider({
    send: jest.fn().mockResolvedValue({
      SecretString: JSON.stringify({ webhookSecret: WEBHOOK_SECRET }),
    }),
  } as never);
  return new WebhookNotifier(configProvider);
}

describe("WebhookNotifier", () => {
  it("hace POST exitoso con headers y body correctos", async () => {
    const mockPost = jest.spyOn(axios, "post").mockResolvedValue({ status: 200 } as never);
    const notifier = createNotifier();

    await notifier.notify("key.jpg", true, "Approved");

    expect(mockPost).toHaveBeenCalledWith(
      "https://example.com/webhook",
      { s3Key: "key.jpg", isApproved: true, reason: "Approved" },
      {
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Secret": WEBHOOK_SECRET,
        },
        timeout: 5000,
      },
    );
  });

  it("lanza error en HTTP 4xx", async () => {
    jest.spyOn(axios, "post").mockRejectedValue({
      isAxiosError: true,
      response: { status: 400, data: { error: "bad request" } },
    });
    const notifier = createNotifier();

    await expect(notifier.notify("key.jpg", false, "Rejected")).rejects.toThrow(
      'Webhook respondió con error 400 para s3Key="key.jpg".',
    );
  });

  it("lanza error en HTTP 5xx", async () => {
    jest.spyOn(axios, "post").mockRejectedValue({
      isAxiosError: true,
      response: { status: 500, data: { error: "server error" } },
    });
    const notifier = createNotifier();

    await expect(notifier.notify("key.jpg", false, "Rejected")).rejects.toThrow(
      'Webhook respondió con error 500 para s3Key="key.jpg".',
    );
  });

  it("lanza error si WEBHOOK_URL no está definida", async () => {
    delete process.env.WEBHOOK_URL;
    const notifier = createNotifier();

    await expect(notifier.notify("key.jpg", true, "Approved")).rejects.toThrow(
      "WEBHOOK_URL no está definida",
    );
  });

  it("lanza error genérico en error no-Axios", async () => {
    jest.spyOn(axios, "post").mockRejectedValue(new Error("Network failure"));
    const notifier = createNotifier();

    await expect(notifier.notify("key.jpg", true, "Approved")).rejects.toThrow(
      "Falló la llamada al webhook de moderación.",
    );
  });
});
