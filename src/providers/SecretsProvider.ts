import {
  SecretsManagerClient,
  GetSecretValueCommand,
} from "@aws-sdk/client-secrets-manager";
import { IConfigProvider } from "../interfaces/index.js";

export class SecretsProvider implements IConfigProvider {
  private client: SecretsManagerClient;
  private cachedSecret: string | null = null;

  constructor(client?: SecretsManagerClient) {
    this.client = client ?? new SecretsManagerClient({});
  }

  async getWebhookSecret(): Promise<string> {
    if (this.cachedSecret) return this.cachedSecret;

    const command = new GetSecretValueCommand({
      SecretId: process.env.SECRET_NAME,
    });

    const response = await this.client.send(command);
    const raw = response.SecretString?.trim();

    if (!raw) {
      throw new Error(
        `El secreto "${process.env.SECRET_NAME}" no tiene SecretString.`,
      );
    }

    let secret: string;
    try {
      const secretPayload = JSON.parse(raw);
      secret =
        secretPayload.MODERATION_WEBHOOK_SECRET ??
        secretPayload.webhookSecret ??
        secretPayload.webhookToken ??
        secretPayload.password;
      if (!secret) {
        throw new Error(
          "El secreto JSON no define webhookSecret, webhookToken ni password.",
        );
      }
    } catch (error) {
      if (error instanceof SyntaxError) {
        secret = raw;
      } else {
        throw new Error("No se pudo interpretar el secreto del webhook.", {
          cause: error,
        });
      }
    }

    this.cachedSecret = secret;
    return this.cachedSecret;
  }
}
