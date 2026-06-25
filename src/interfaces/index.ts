export interface ModerationResult {
  isApproved: boolean;
  reason: string;
}

export interface EventBridgeEvent {
  detail?: {
    bucket?: {
      name?: string;
    };
    object?: {
      key?: string;
    };
  };
}

export interface IConfigProvider {
  getWebhookSecret(): Promise<string>;
}

export interface IModerationService {
  moderate(bucket: string, key: string): Promise<ModerationResult>;
}

export interface INotificationService {
  notify(s3Key: string, isApproved: boolean, reason: string): Promise<void>;
}
