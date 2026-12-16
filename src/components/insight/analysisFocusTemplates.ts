export const analysisFocusPresets = [
  {
    name: "Public perception",
    context: (subject: string) => `Evaluate public perception specifically concerning ${subject}. Include direct and clearly attributable indirect sentiment, support, opposition, praise, criticism, mockery, recurring narratives, polarization, and reputational or political risk. Treat uncertain attribution as neutral.`,
  },
  {
    name: "Position or issue",
    context: (subject: string) => `Analyze how audiences respond to ${subject}'s position, explanation, defense, argument, or identifiable side of the issue. Separate sentiment toward ${subject} from sentiment toward other people, institutions, parties, or the broader topic.`,
  },
  {
    name: "Reputation and risk",
    context: (subject: string) => `Focus on reputational signals affecting ${subject}: accusations, praise, criticism, defenses, political attacks, emerging risks, recurring narratives, and whether comment sentiment aligns with available reaction signals.`,
  },
  {
    name: "General topic",
    context: (subject: string) => `Analyze public sentiment and recurring narratives about ${subject}. Identify the dominant tone, competing viewpoints, key concerns, risks, and recommended communications actions without attributing sentiment to unrelated people or organizations.`,
  },
] as const;

export const DEFAULT_ANALYSIS_SUBJECT = "Alan Peter Cayetano";
export const DEFAULT_ANALYSIS_CONTEXT = analysisFocusPresets[0].context(DEFAULT_ANALYSIS_SUBJECT);
