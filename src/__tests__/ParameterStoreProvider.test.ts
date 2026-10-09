import { GetParameterCommand } from "@aws-sdk/client-ssm";
import type { SSMClient } from "@aws-sdk/client-ssm";
import { ParameterStoreProvider } from "../providers/ParameterStoreProvider.js";

const PARAMETER_NAME_BAK = process.env.PARAMETER_NAME;

beforeEach(() => {
  process.env.PARAMETER_NAME = "/test/webhook";
});

afterEach(() => {
  process.env.PARAMETER_NAME = PARAMETER_NAME_BAK;
});

function clientWith(send: jest.Mock) {
  return { send } as unknown as SSMClient;
}

describe("ParameterStoreProvider", () => {
  it("retorna el valor del parámetro sin espacios", async () => {
    const send = jest.fn().mockResolvedValue({ Parameter: { Value: "  super-secret\n" } });
    const provider = new ParameterStoreProvider(clientWith(send));

    await expect(provider.getWebhookSecret()).resolves.toBe("super-secret");
  });

  it("pide el parámetro PARAMETER_NAME con WithDecryption", async () => {
    const send = jest.fn().mockResolvedValue({ Parameter: { Value: "s" } });
    const provider = new ParameterStoreProvider(clientWith(send));

    await provider.getWebhookSecret();

    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(GetParameterCommand);
    expect(command.input).toEqual({ Name: "/test/webhook", WithDecryption: true });
  });

  it.each([
    ["sin Parameter", {}],
    ["sin Value", { Parameter: {} }],
    ["Value en blanco", { Parameter: { Value: "   " } }],
  ])("lanza error si la respuesta viene %s", async (_label, response) => {
    const send = jest.fn().mockResolvedValue(response);
    const provider = new ParameterStoreProvider(clientWith(send));

    await expect(provider.getWebhookSecret()).rejects.toThrow(
      'El parámetro "/test/webhook" no tiene valor.',
    );
  });

  it("propaga el error del SDK y no cachea", async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new Error("ParameterNotFound"))
      .mockResolvedValueOnce({ Parameter: { Value: "ok" } });
    const provider = new ParameterStoreProvider(clientWith(send));

    await expect(provider.getWebhookSecret()).rejects.toThrow("ParameterNotFound");
    await expect(provider.getWebhookSecret()).resolves.toBe("ok");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("usa caché en segunda llamada", async () => {
    const send = jest.fn().mockResolvedValue({ Parameter: { Value: "cached" } });
    const provider = new ParameterStoreProvider(clientWith(send));

    expect(await provider.getWebhookSecret()).toBe("cached");
    expect(await provider.getWebhookSecret()).toBe("cached");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
