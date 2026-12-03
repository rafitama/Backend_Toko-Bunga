import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import pool from "./config/database";
import authRoutes from "./routes/authRoutes";
import userRoutes from "./routes/userRoutes";
import kategoriRoutes from "./routes/kategoriRoutes";
import produkRoutes from "./routes/produkRoutes";
import pesananRoutes from "./routes/pesananRoutes";
import adminRoutes from "./routes/adminRoutes";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.status(200).json({
    message: "Backend Floréa berhasil berjalan!",
  });
});

app.get("/api/health/db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.status(200).json({
      message: "Koneksi database berhasil!",
      waktu_database: result.rows[0].now,
    });
  } catch (error) {
    console.error("Database error:", error);

    res.status(500).json({
      message: "Koneksi database gagal!",
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/kategori", kategoriRoutes);
app.use("/api/produk", produkRoutes);
app.use("/api/pesanan", pesananRoutes);
app.use("/api/admin", adminRoutes);

// Menangani endpoint yang tidak ditemukan.
app.use((req, res) => {
  res.status(404).json({
    message: "Endpoint tidak ditemukan",
  });
});

// Menangani error upload dan error lainnya.
app.use(
  (
    error: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    console.error("Server error:", error);

    if (error instanceof Error && error.message.includes("Format gambar")) {
      return res.status(400).json({
        message: error.message,
      });
    }

    if (error?.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        message: "Ukuran gambar maksimal 5 MB",
      });
    }

    return res.status(500).json({
      message: "Terjadi kesalahan pada server",
    });
  },
);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Backend Floréa berjalan di http://localhost:${PORT}`);
});
