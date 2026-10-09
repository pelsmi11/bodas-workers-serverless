import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { IConfigProvider } from "../interfaces/index.js";

export class ParameterStoreProvider implements IConfigProvider {
  private client: SSMClient;
  private cachedSecret: string | null = null;

  constructor(client?: SSMClient) {
    this.client = client ?? new SSMClient({});
  }

  async getWebhookSecret(): Promise<string> {
    if (this.cachedSecret) return this.cachedSecret;

    const name = process.env.PARAMETER_NAME;
    const response = await this.client.send(
      new GetParameterCommand({ Name: name, WithDecryption: true }),
    );
    const value = response.Parameter?.Value?.trim();

    if (!value) {
      throw new Error(`El parámetro "${name}" no tiene valor.`);
    }

    this.cachedSecret = value;
    return this.cachedSecret;
  }
}
