import { Request, Response } from "express";
import pool from "../config/database";

// Statistik untuk dashboard admin
export const getDashboardAdmin = async (req: Request, res: Response) => {
  try {
    const statistik = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM users
         WHERE role = 'pelanggan') AS total_pelanggan,

        (SELECT COUNT(*) FROM produk)
          AS total_produk,

        (SELECT COUNT(*) FROM pesanan)
          AS total_pesanan,

        (SELECT COUNT(*) FROM pesanan
         WHERE status = 'menunggu')
          AS pesanan_menunggu,

        (SELECT COUNT(*) FROM pesanan
         WHERE status = 'diproses')
          AS pesanan_diproses,

        (SELECT COUNT(*) FROM pesanan
         WHERE status = 'selesai')
          AS pesanan_selesai,

        (SELECT COALESCE(SUM(total_harga), 0)
         FROM pesanan
         WHERE status = 'selesai')
          AS total_penjualan
    `);

    const pesananTerbaru = await pool.query(`
      SELECT
        p.id,
        p.nama_penerima,
        p.total_harga,
        p.status,
        p.metode_pengambilan,
        p.tanggal_pesanan,
        u.nama AS nama_pelanggan
      FROM pesanan p
      JOIN users u ON u.id = p.user_id
      ORDER BY p.tanggal_pesanan DESC
      LIMIT 5
    `);

    return res.status(200).json({
      message: "Data dashboard berhasil diambil",
      data: {
        statistik: statistik.rows[0],
        pesanan_terbaru: pesananTerbaru.rows,
      },
    });
  } catch (error) {
    console.error("Dashboard admin error:", error);

    return res.status(500).json({
      message: "Gagal mengambil data dashboard",
    });
  }
};

// Daftar seluruh pelanggan
export const getDaftarPelanggan = async (req: Request, res: Response) => {
  try {
    const search = String(req.query.search || "").trim();

    const result = await pool.query(
      `
      SELECT
        u.id,
        u.nama,
        u.email,
        u.no_hp,
        u.foto_profil,
        u.created_at,
        COUNT(p.id)::INTEGER AS total_pesanan,
        MAX(p.tanggal_pesanan)
          AS tanggal_pesanan_terakhir,
        COALESCE(
          SUM(p.total_harga) FILTER (
            WHERE p.status = 'selesai'
          ), 0
        ) AS total_transaksi
      FROM users u
      LEFT JOIN pesanan p ON p.user_id = u.id
      WHERE u.role = 'pelanggan'
        AND (
          u.nama ILIKE $1
          OR u.email ILIKE $1
        )
      GROUP BY u.id
      ORDER BY u.created_at DESC
      `,
      [`%${search}%`],
    );

    return res.status(200).json({
      message: "Daftar pelanggan berhasil diambil",
      data: result.rows,
    });
  } catch (error) {
    console.error("Daftar pelanggan error:", error);

    return res.status(500).json({
      message: "Gagal mengambil daftar pelanggan",
    });
  }
};

// Detail pelanggan berdasarkan ID
export const getDetailPelanggan = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID pelanggan tidak valid",
      });
    }

    const pelanggan = await pool.query(
      `
      SELECT
        id,
        nama,
        email,
        no_hp,
        foto_profil,
        created_at
      FROM users
      WHERE id = $1 AND role = 'pelanggan'
      `,
      [id],
    );

    if (pelanggan.rows.length === 0) {
      return res.status(404).json({
        message: "Pelanggan tidak ditemukan",
      });
    }

    const pesanan = await pool.query(
      `
      SELECT
        id,
        nama_penerima,
        no_hp,
        metode_pengambilan,
        alamat_pengiriman,
        catatan,
        ongkir,
        total_harga,
        status,
        tanggal_pesanan
      FROM pesanan
      WHERE user_id = $1
      ORDER BY tanggal_pesanan DESC
      `,
      [id],
    );

    return res.status(200).json({
      message: "Detail pelanggan berhasil diambil",
      data: {
        pelanggan: pelanggan.rows[0],
        pesanan: pesanan.rows,
      },
    });
  } catch (error) {
    console.error("Detail pelanggan error:", error);

    return res.status(500).json({
      message: "Gagal mengambil detail pelanggan",
    });
  }
};
