import { ModerationCategory } from "../types/ModerationCategories.js";

export type ModerationAction = "REJECT";

export interface ModerationRule {
  threshold: number;
  action: ModerationAction;
}

/**
 * Política de moderación: mapea categorías de Rekognition a umbrales y acciones.
 *
 * Cada regla define:
 *   - threshold: confianza mínima (0-100) para considerar la etiqueta como válida
 *   - action: acción a tomar ("REJECT" = rechazar la imagen)
 *
 * El MinConfidence de la API debe ser igual al threshold más bajo (55)
 * para capturar todas las etiquetas relevantes.
 */
export const DEFAULT_POLICY: Record<string, ModerationRule> = {
  [ModerationCategory.RUDE_GESTURES]:       { threshold: 55, action: "REJECT" },
  [ModerationCategory.EXPLICIT_NUDITY]:     { threshold: 60, action: "REJECT" },
  [ModerationCategory.SUGGESTIVE]:          { threshold: 65, action: "REJECT" },
  [ModerationCategory.VIOLENCE]:            { threshold: 60, action: "REJECT" },
  [ModerationCategory.VISUALLY_DISTURBING]: { threshold: 65, action: "REJECT" },
  [ModerationCategory.WEAPONS]:             { threshold: 60, action: "REJECT" },
  [ModerationCategory.DRUGS_AND_TOBACCO]:   { threshold: 60, action: "REJECT" },
  [ModerationCategory.ALCOHOL]:             { threshold: 65, action: "REJECT" },
  [ModerationCategory.HATE_SYMBOLS]:        { threshold: 55, action: "REJECT" },
};
