export type LocalDeletionRequest = {
  id: string; // member ID, also the document key
  requestId: string;
  status: "pending" | "processing" | "completed";
  requestedAt: string;
  completedAt?: string;
};
