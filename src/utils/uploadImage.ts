import cloudinary from "../config/cloudinary";

const uploadImage = (file: Express.Multer.File): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file || !file.buffer || file.buffer.length === 0) {
      return reject(new Error("File gambar kosong atau tidak valid."));
    }

    let settled = false;

    const finish = (error?: Error, url?: string) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      if (error) {
        reject(error);
      } else if (url) {
        resolve(url);
      } else {
        reject(new Error("Cloudinary tidak mengembalikan URL gambar."));
      }
    };

    console.log(
      `[Cloudinary] Memulai upload: ${file.originalname} (${file.size} bytes)`,
    );

    const timer = setTimeout(() => {
      console.error("[Cloudinary] Upload melewati batas waktu.");

      finish(new Error("Upload gambar ke Cloudinary timeout."));
      stream.destroy();
    }, 60000);

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "florea",
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          console.error("[Cloudinary] Upload gagal:", error);
          return finish(new Error(error.message || "Upload gambar gagal."));
        }

        if (!result?.secure_url) {
          return finish(
            new Error("URL gambar dari Cloudinary tidak ditemukan."),
          );
        }

        console.log("[Cloudinary] Upload berhasil:", result.secure_url);

        finish(undefined, result.secure_url);
      },
    );

    stream.on("error", (error: Error) => {
      console.error("[Cloudinary] Stream error:", error);
      finish(error);
    });

    stream.end(file.buffer);
  });
};

export default uploadImage;
