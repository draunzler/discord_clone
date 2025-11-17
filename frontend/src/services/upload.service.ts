import { apiClient } from "@/lib/api-client";
import type { UploadedFile } from "@/lib/types";

export const uploadService = {
  async uploadFile(file: File): Promise<UploadedFile> {
    const formData = new FormData();
    formData.append("file", file);
    return apiClient.post<UploadedFile>("/api/upload/", formData);
  },

  getFileUrl(filename: string): string {
    return `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/api/upload/files/${filename}`;
  },
};

