import { Request, Response } from "express";
import { z } from "zod";
import pool from "../config/database";
import uploadImage from "../utils/uploadImage";

const produkSchema = z.object({
  kategori_id: z.coerce.number().int().positive(),
  nama_produk: z.string().min(2).max(150),
  deskripsi: z.string().min(5),
  harga: z.coerce.number().min(0),
  stok: z.coerce.number().int().min(0),
  aktif: z
    .preprocess((value) => value === "true" || value === true, z.boolean())
    .optional(),
  tinggi_cm: z.coerce.number().positive().nullable().optional(),
  lebar_cm: z.coerce.number().positive().nullable().optional(),
  panjang_cm: z.coerce.number().positive().nullable().optional(),
});

export const getProduk = async (req: Request, res: Response) => {
  try {
    const { kategori_id, search } = req.query;

    let query = `
      SELECT p.*, k.nama_kategori
      FROM produk p
      JOIN kategori k ON k.id = p.kategori_id
      WHERE p.aktif = TRUE
    `;

    const values: any[] = [];

    if (kategori_id) {
      values.push(Number(kategori_id));
      query += ` AND p.kategori_id = $${values.length}`;
    }

    if (search) {
      values.push(`%${String(search)}%`);
      query += ` AND p.nama_produk ILIKE $${values.length}`;
    }

    query += " ORDER BY p.created_at DESC";

    const result = await pool.query(query, values);

    return res.status(200).json({
      message: "Data produk berhasil diambil",
      data: result.rows,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal mengambil data produk",
    });
  }
};

export const getProdukAdmin = async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT p.*, k.nama_kategori
      FROM produk p
      JOIN kategori k ON k.id = p.kategori_id
      ORDER BY p.created_at DESC
    `);

    return res.status(200).json({
      message: "Data produk berhasil diambil",
      data: result.rows,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal mengambil data produk",
    });
  }
};

export const getProdukById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID produk tidak valid",
      });
    }

    const result = await pool.query(
      `SELECT p.*, k.nama_kategori
       FROM produk p
       JOIN kategori k ON k.id = p.kategori_id
       WHERE p.id = $1 AND p.aktif = TRUE`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Produk tidak ditemukan",
      });
    }

    return res.status(200).json({
      message: "Detail produk berhasil diambil",
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal mengambil detail produk",
    });
  }
};

export const createProduk = async (req: Request, res: Response) => {
  try {
    const validation = produkSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data produk tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const data = validation.data;

    const kategori = await pool.query("SELECT id FROM kategori WHERE id = $1", [
      data.kategori_id,
    ]);

    if (kategori.rows.length === 0) {
      return res.status(404).json({
        message: "Kategori tidak ditemukan",
      });
    }

    let gambar: string | null = null;

    if (req.file) {
      gambar = await uploadImage(req.file);
    }

    const result = await pool.query(
      `INSERT INTO produk (
        kategori_id, nama_produk, deskripsi, harga, stok,
        gambar, aktif, tinggi_cm, lebar_cm, panjang_cm
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING *`,
      [
        data.kategori_id,
        data.nama_produk,
        data.deskripsi,
        data.harga,
        data.stok,
        gambar,
        data.aktif ?? true,
        data.tinggi_cm ?? null,
        data.lebar_cm ?? null,
        data.panjang_cm ?? null,
      ],
    );

    return res.status(201).json({
      message: "Produk berhasil ditambahkan",
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal menambahkan produk",
    });
  }
};

export const updateProduk = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const validation = produkSchema.safeParse(req.body);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID produk tidak valid",
      });
    }

    if (!validation.success) {
      return res.status(400).json({
        message: "Data produk tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const data = validation.data;

    const existing = await pool.query(
      "SELECT gambar FROM produk WHERE id = $1",
      [id],
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({
        message: "Produk tidak ditemukan",
      });
    }

    const kategori = await pool.query("SELECT id FROM kategori WHERE id = $1", [
      data.kategori_id,
    ]);

    if (kategori.rows.length === 0) {
      return res.status(404).json({
        message: "Kategori tidak ditemukan",
      });
    }

    let gambar = existing.rows[0].gambar;

    if (req.file) {
      gambar = await uploadImage(req.file);
    }

    const result = await pool.query(
      `UPDATE produk SET
        kategori_id = $1,
        nama_produk = $2,
        deskripsi = $3,
        harga = $4,
        stok = $5,
        gambar = $6,
        aktif = $7,
        tinggi_cm = $8,
        lebar_cm = $9,
        panjang_cm = $10
      WHERE id = $11
      RETURNING *`,
      [
        data.kategori_id,
        data.nama_produk,
        data.deskripsi,
        data.harga,
        data.stok,
        gambar,
        data.aktif ?? true,
        data.tinggi_cm ?? null,
        data.lebar_cm ?? null,
        data.panjang_cm ?? null,
        id,
      ],
    );

    return res.status(200).json({
      message: "Produk berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal memperbarui produk",
    });
  }
};

export const deleteProduk = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID produk tidak valid",
      });
    }

    const result = await pool.query(
      "DELETE FROM produk WHERE id = $1 RETURNING id",
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Produk tidak ditemukan",
      });
    }

    return res.status(200).json({
      message: "Produk berhasil dihapus",
    });
  } catch (error: any) {
    if (error.code === "23503") {
      return res.status(409).json({
        message: "Produk tidak dapat dihapus karena sudah ada dalam pesanan",
      });
    }

    console.error(error);

    return res.status(500).json({
      message: "Gagal menghapus produk",
    });
  }
};
