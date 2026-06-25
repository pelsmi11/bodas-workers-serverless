import axios from "axios";
import { IConfigProvider, INotificationService } from "../interfaces/index.js";

export class WebhookNotifier implements INotificationService {
  constructor(private configProvider: IConfigProvider) {}

  async notify(s3Key: string, isApproved: boolean, reason: string): Promise<void> {
    const webhookUrl = process.env.WEBHOOK_URL;
    if (!webhookUrl) {
      throw new Error(
        "WEBHOOK_URL no está definida en las variables de entorno.",
      );
    }

    const webhookSecret = await this.configProvider.getWebhookSecret();

    try {
      await axios.post(
        webhookUrl,
        { s3Key, isApproved, reason },
        {
          headers: {
            "Content-Type": "application/json",
            "X-Webhook-Secret": webhookSecret,
          },
          timeout: 5000,
        },
      );
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `Webhook respondió con error ${error.response?.status ?? "sin estado"} para s3Key="${s3Key}". ` +
            `Body: ${JSON.stringify(error.response?.data)}`,
          { cause: error },
        );
      }

      throw new Error("Falló la llamada al webhook de moderación.", {
        cause: error,
      });
    }
  }
}
