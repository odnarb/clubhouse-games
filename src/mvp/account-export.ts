import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import type { ClubApi } from "./api";
import { localConnectionState } from "./local-server";

export async function exportAccountData(api: ClubApi): Promise<string> {
  let fileUri: string;
  if (localConnectionState().available) {
    fileUri = await api.exportLocalAccountFile();
  } else {
    const data = await api.request<unknown>("/api/me/export");
    const json = JSON.stringify(data, null, 2);
    if (!Capacitor.isNativePlatform()) {
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `table121-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return "Your account data has been downloaded as JSON.";
    }
    const file = await Filesystem.writeFile({
      path: `account-exports/table121-my-data-${Date.now()}.json`,
      data: json, directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true,
    });
    fileUri = file.uri;
  }
  await Share.share({
    title: "Your Table 121 data", files: [fileUri], dialogTitle: "Save or share your account data",
  });
  return "Your account data was prepared for sharing.";
}
