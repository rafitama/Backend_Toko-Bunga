import { Request, Response } from "express";
import { z } from "zod";
import pool from "../config/database";
import uploadImage from "../utils/uploadImage";

const kategoriSchema = z.object({
  nama_kategori: z.string().trim().min(2).max(100),
  deskripsi: z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().nullable().optional(),
  ),
});

const getValidId = (value: string | string[] | undefined): number | null => {
  if (typeof value !== "string") {
    return null;
  }

  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return id;
};

// GET SEMUA KATEGORI
export const getKategori = async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT id, nama_kategori, deskripsi, gambar, created_at
       FROM kategori
       ORDER BY id ASC`,
    );

    return res.status(200).json({
      message: "Data kategori berhasil diambil",
      data: result.rows,
    });
  } catch (error) {
    console.error("Get kategori error:", error);

    return res.status(500).json({
      message: "Gagal mengambil data kategori",
    });
  }
};

// GET KATEGORI BERDASARKAN ID
export const getKategoriById = async (req: Request, res: Response) => {
  try {
    const id = getValidId(req.params.id);

    if (!id) {
      return res.status(400).json({
        message: "ID kategori tidak valid",
      });
    }

    const result = await pool.query(
      `SELECT id, nama_kategori, deskripsi, gambar, created_at
       FROM kategori
       WHERE id = $1`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Kategori tidak ditemukan",
      });
    }

    return res.status(200).json({
      message: "Detail kategori berhasil diambil",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get kategori by ID error:", error);

    return res.status(500).json({
      message: "Gagal mengambil detail kategori",
    });
  }
};

// TAMBAH KATEGORI
export const createKategori = async (req: Request, res: Response) => {
  try {
    const validation = kategoriSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data kategori tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "Gambar kategori wajib diunggah",
      });
    }

    const { nama_kategori, deskripsi } = validation.data;

    const gambar = await uploadImage(req.file);

    const result = await pool.query(
      `INSERT INTO kategori (
        nama_kategori,
        deskripsi,
        gambar
      )
      VALUES ($1, $2, $3)
      RETURNING *`,
      [nama_kategori, deskripsi ?? null, gambar],
    );

    return res.status(201).json({
      message: "Kategori berhasil ditambahkan",
      data: result.rows[0],
    });
  } catch (error: any) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Nama kategori sudah digunakan",
      });
    }

    console.error("Create kategori error:", error);

    return res.status(500).json({
      message: "Gagal menambahkan kategori",
    });
  }
};

// UPDATE KATEGORI
export const updateKategori = async (req: Request, res: Response) => {
  try {
    const id = getValidId(req.params.id);

    if (!id) {
      return res.status(400).json({
        message: "ID kategori tidak valid",
      });
    }

    const validation = kategoriSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data kategori tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const existing = await pool.query("SELECT * FROM kategori WHERE id = $1", [
      id,
    ]);

    if (existing.rows.length === 0) {
      return res.status(404).json({
        message: "Kategori tidak ditemukan",
      });
    }

    const { nama_kategori, deskripsi } = validation.data;

    // Jika gambar baru diunggah, gunakan gambar baru.
    // Jika tidak, pertahankan gambar sebelumnya.
    let gambar = existing.rows[0].gambar;

    if (req.file) {
      gambar = await uploadImage(req.file);
    }

    const result = await pool.query(
      `UPDATE kategori
       SET nama_kategori = $1,
           deskripsi = $2,
           gambar = $3
       WHERE id = $4
       RETURNING *`,
      [nama_kategori, deskripsi ?? null, gambar, id],
    );

    return res.status(200).json({
      message: "Kategori berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (error: any) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Nama kategori sudah digunakan",
      });
    }

    console.error("Update kategori error:", error);

    return res.status(500).json({
      message: "Gagal memperbarui kategori",
    });
  }
};

// HAPUS KATEGORI
export const deleteKategori = async (req: Request, res: Response) => {
  try {
    const id = getValidId(req.params.id);

    if (!id) {
      return res.status(400).json({
        message: "ID kategori tidak valid",
      });
    }

    const result = await pool.query(
      "DELETE FROM kategori WHERE id = $1 RETURNING id",
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Kategori tidak ditemukan",
      });
    }

    return res.status(200).json({
      message: "Kategori berhasil dihapus",
    });
  } catch (error: any) {
    if (error.code === "23503") {
      return res.status(409).json({
        message: "Kategori tidak dapat dihapus karena masih digunakan produk",
      });
    }

    console.error("Delete kategori error:", error);

    return res.status(500).json({
      message: "Gagal menghapus kategori",
    });
  }
};
