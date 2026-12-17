import { ImageModerator } from "../services/ImageModerator.js";
import type { RekognitionClient } from "@aws-sdk/client-rekognition";

function mockClient(response: unknown) {
  return {
    send: jest.fn().mockResolvedValue(response),
  } as unknown as RekognitionClient;
}

describe("ImageModerator", () => {
  describe("casos base", () => {
    it("aprueba imagen sin etiquetas de moderación", async () => {
      const client = mockClient({ ModerationLabels: [] });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(true);
      expect(result.reason).toBe("Approved by Rekognition");
    });

    it("rechaza imagen con etiquetas que superan el threshold", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Explicit Nudity", Confidence: 85.3 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(false);
      expect(result.reason).toContain("Explicit Nudity");
      expect(result.reason).toContain("85.3");
    });

    it("rechaza con etiquetas múltiples", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Explicit Nudity", Confidence: 95.0 },
          { Name: "Violence", Confidence: 70.2 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(false);
      expect(result.reason).toContain("Explicit Nudity");
      expect(result.reason).toContain("Violence");
    });

    it("rechaza una etiqueta de nivel superior, que llega con ParentName vacío", async () => {
      const client = mockClient({
        ModerationLabels: [{ Name: "Explicit Nudity", ParentName: "", Confidence: 91.24 }],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(false);
      expect(result.reason).toBe("Rejected by Rekognition: Explicit Nudity (91.2%)");
    });

    it("propaga error del cliente Rekognition", async () => {
      const client = mockClient(new Error("Rekognition timeout"));
      client.send = jest.fn().mockRejectedValue(new Error("Rekognition timeout"));
      const moderator = new ImageModerator(client);

      await expect(moderator.moderate("bucket", "key.jpg")).rejects.toThrow(
        "Rekognition timeout",
      );
    });
  });

  describe("rude gestures (Middle Finger)", () => {
    it("rechaza Middle Finger con confianza alta (75%)", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Middle Finger", ParentName: "Rude Gestures", Confidence: 75.0 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(false);
      expect(result.reason).toContain("Middle Finger");
      expect(result.reason).toContain("75.0");
    });

    it("aprueba imagen con Middle Finger bajo el threshold (40%)", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Middle Finger", ParentName: "Rude Gestures", Confidence: 40.0 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(true);
      expect(result.reason).toBe("Approved by Rekognition");
    });

    it("rechaza Middle Finger en el límite del threshold (55%)", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Middle Finger", ParentName: "Rude Gestures", Confidence: 55.0 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(false);
      expect(result.reason).toContain("Middle Finger");
      expect(result.reason).toContain("55.0");
    });
  });

  describe("filtrado por categoría", () => {
    it("rechaza solo las etiquetas que superan su threshold por categoría", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Middle Finger", ParentName: "Rude Gestures", Confidence: 75.0 },
          { Name: "Explicit Nudity", Confidence: 40.0 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(false);
      expect(result.reason).toContain("Middle Finger");
      expect(result.reason).not.toContain("Explicit Nudity");
    });

    it("aprueba cuando todas las etiquetas están bajo su threshold", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Middle Finger", ParentName: "Rude Gestures", Confidence: 45.0 },
          { Name: "Explicit Nudity", Confidence: 55.0 },
          { Name: "Violence", Confidence: 50.0 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(true);
      expect(result.reason).toBe("Approved by Rekognition");
    });

    it("ignora etiquetas sin categoría conocida en la política", async () => {
      const client = mockClient({
        ModerationLabels: [
          { Name: "Unknown Category", Confidence: 99.0 },
        ],
      });
      const moderator = new ImageModerator(client);

      const result = await moderator.moderate("bucket", "key.jpg");

      expect(result.isApproved).toBe(true);
      expect(result.reason).toBe("Approved by Rekognition");
    });
  });
});
