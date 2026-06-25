import { SecretsProvider } from "../providers/SecretsProvider.js";
import type { SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

const SECRET_NAME_BAK = process.env.SECRET_NAME;

beforeEach(() => {
  process.env.SECRET_NAME = "test/secret";
});

afterEach(() => {
  process.env.SECRET_NAME = SECRET_NAME_BAK;
});

function mockClient(response: unknown) {
  return {
    send: jest.fn().mockResolvedValue(response),
  } as unknown as SecretsManagerClient;
}

describe("SecretsProvider", () => {
  it("retorna el secreto desde un JSON con webhookSecret", async () => {
    const client = mockClient({
      SecretString: JSON.stringify({ webhookSecret: "super-secret" }),
    });
    const provider = new SecretsProvider(client);
    await expect(provider.getWebhookSecret()).resolves.toBe("super-secret");
  });

  it("retorna el secreto desde un JSON con webhookToken", async () => {
    const client = mockClient({
      SecretString: JSON.stringify({ webhookToken: "token-secret" }),
    });
    const provider = new SecretsProvider(client);
    await expect(provider.getWebhookSecret()).resolves.toBe("token-secret");
  });

  it("retorna el secreto desde texto plano si no es JSON", async () => {
    const client = mockClient({
      SecretString: "plain-text-secret",
    });
    const provider = new SecretsProvider(client);
    await expect(provider.getWebhookSecret()).resolves.toBe("plain-text-secret");
  });

  it("lanza error si SecretString está vacío", async () => {
    const client = mockClient({
      SecretString: undefined,
    });
    const provider = new SecretsProvider(client);
    await expect(provider.getWebhookSecret()).rejects.toThrow(
      'El secreto "test/secret" no tiene SecretString.',
    );
  });

  it("lanza error si JSON no tiene campos conocidos", async () => {
    const client = mockClient({
      SecretString: JSON.stringify({ foo: "bar" }),
    });
    const provider = new SecretsProvider(client);
    await expect(provider.getWebhookSecret()).rejects.toThrow(
      "No se pudo interpretar el secreto del webhook.",
    );
  });

  it("usa caché en segunda llamada", async () => {
    const send = jest.fn().mockResolvedValue({
      SecretString: JSON.stringify({ webhookSecret: "cached" }),
    });
    const client = { send } as unknown as SecretsManagerClient;
    const provider = new SecretsProvider(client);

    const first = await provider.getWebhookSecret();
    const second = await provider.getWebhookSecret();

    expect(first).toBe("cached");
    expect(second).toBe("cached");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
