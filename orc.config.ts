/**
 * Orchestrator Configuration
 *
 * This file configures the Orchestrator ecosystem for your project.
 * See: https://github.com/orc-g2i-ai/orchestrator
 */

import { defineConfig } from "@orc/shared";

export default defineConfig({
  // Project identification
  project: {
    name: "jogo-da-memoria",
    root: ".",
  },

  // Litmus settings (quality auditing)
  litmus: {},
});
