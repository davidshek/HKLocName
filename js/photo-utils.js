/* ==========================================================================
   photo-utils.js — Client-side canvas compression for iOS IndexedDB storage
   ========================================================================== */

export function compressImageFile(file, maxEdge = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('無法讀取相片檔案'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('相片格式無法解析'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxEdge || height > maxEdge) {
          if (width >= height) {
            height = Math.round((height * maxEdge) / width);
            width = maxEdge;
          } else {
            width = Math.round((width * maxEdge) / height);
            height = maxEdge;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({
          dataUrl,
          width,
          height,
          bytes: Math.round((dataUrl.length * 3) / 4)
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
