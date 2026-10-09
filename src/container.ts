import { ParameterStoreProvider } from "./providers/ParameterStoreProvider.js";
import { ImageModerator } from "./services/ImageModerator.js";
import { WebhookNotifier } from "./services/WebhookNotifier.js";
import { ModerationWorker } from "./orchestrator/ModerationWorker.js";
import type {
  IConfigProvider,
  IModerationService,
  INotificationService,
} from "./interfaces/index.js";
import type { SQSHandler } from "aws-lambda";

export interface Dependencies {
  configProvider: IConfigProvider;
  moderationService: IModerationService;
  notificationService: INotificationService;
}

export function createHandler(deps?: Partial<Dependencies>): SQSHandler {
  const configProvider = deps?.configProvider ?? new ParameterStoreProvider();
  const moderationService = deps?.moderationService ?? new ImageModerator();
  const notificationService =
    deps?.notificationService ?? new WebhookNotifier(configProvider);

  const worker = new ModerationWorker(moderationService, notificationService);

  return (event) => worker.process(event);
}
