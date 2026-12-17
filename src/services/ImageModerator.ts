import {
  RekognitionClient,
  DetectModerationLabelsCommand,
  ModerationLabel,
} from "@aws-sdk/client-rekognition";
import { IModerationService, ModerationResult } from "../interfaces/index.js";
import { DEFAULT_POLICY } from "../config/ModerationPolicy.js";

export class ImageModerator implements IModerationService {
  private client: RekognitionClient;

  constructor(client?: RekognitionClient) {
    this.client = client ?? new RekognitionClient({});
  }

  async moderate(bucket: string, key: string): Promise<ModerationResult> {
    const command = new DetectModerationLabelsCommand({
      Image: {
        S3Object: {
          Bucket: bucket,
          Name: key,
        },
      },
      MinConfidence: 55,
    });

    const { ModerationLabels } = await this.client.send(command);

    if (!ModerationLabels || ModerationLabels.length === 0) {
      return { isApproved: true, reason: "Approved by Rekognition" };
    }

    const rejectedLabels = this.filterByPolicy(ModerationLabels);

    if (rejectedLabels.length === 0) {
      return { isApproved: true, reason: "Approved by Rekognition" };
    }

    const labelsSummary = rejectedLabels
      .map(
        (label: ModerationLabel) =>
          `${label.Name} (${label.Confidence?.toFixed(1)}%)`,
      )
      .join(", ");

    return {
      isApproved: false,
      reason: `Rejected by Rekognition: ${labelsSummary}`,
    };
  }

  /** Top-level labels come with ParentName "" (not undefined), so they are their own category. */
  private categoryOf(label: ModerationLabel): string | undefined {
    return label.ParentName || label.Name;
  }

  private filterByPolicy(labels: ModerationLabel[]): ModerationLabel[] {
    return labels.filter((label) => {
      const category = this.categoryOf(label);
      const rule = category ? DEFAULT_POLICY[category] : undefined;
      if (!rule) return false;
      return (label.Confidence ?? 0) >= rule.threshold;
    });
  }
}
