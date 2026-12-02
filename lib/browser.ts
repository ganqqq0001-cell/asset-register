export async function postJson<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || "請求失敗，請稍後重試。");
  if (!result) throw new Error("無法讀取伺服器回應。");
  return result as T;
}

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export async function compressImage(file: File) {
  if (file.size > 30 * 1024 * 1024) throw new Error("請選擇 30 MB 以內的圖片。");
  const isHeic = /\.hei[cf]$/i.test(file.name) || /^image\/hei[cf](?:-sequence)?$/i.test(file.type);
  if (file.type && !file.type.startsWith("image/") && !isHeic) throw new Error("請選擇圖片檔案。");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try { await image.decode(); }
    catch {
      throw new Error(isHeic
        ? "這個瀏覽器無法讀取 HEIC／HEIF。請先將照片轉成 JPG 或 PNG，再重新上傳。"
        : "無法讀取照片，請改用 JPG、PNG 或 WebP。");
    }

    const ratio = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("瀏覽器無法處理圖片。");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    return { dataUrl, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressPhotoBatch(files: File[], available: number): Promise<string[]> {
  if (files.length > available) throw new Error(`還可上傳 ${available} 張補充照片，請重新選擇。`);
  const photos: string[] = [];
  for (const file of files) {
    const { dataUrl } = await compressImage(file);
    photos.push(dataUrl);
  }
  return photos;
}
