import { Request, Response } from "express";
import { z } from "zod";
import pool from "../config/database";
import { AuthRequest } from "../middlewares/authMiddleware";

const pesananSchema = z
  .object({
    nama_penerima: z.string().min(3).max(100),
    no_hp: z.string().min(8).max(20),
    metode_pengambilan: z.enum(["delivery", "pickup"]),
    alamat_pengiriman: z.string().optional().nullable(),
    catatan: z.string().max(500).optional().nullable(),
    items: z
      .array(
        z.object({
          produk_id: z.coerce.number().int().positive(),
          jumlah: z.coerce.number().int().positive(),
        }),
      )
      .min(1),
  })
  .refine(
    (data) =>
      new Set(data.items.map((item) => item.produk_id)).size ===
      data.items.length,
    {
      message: "Produk yang sama tidak boleh dimasukkan dua kali",
      path: ["items"],
    },
  );

const statusSchema = z.object({
  status: z.enum(["diproses", "selesai", "dibatalkan"]),
});

export const createPesanan = async (req: AuthRequest, res: Response) => {
  const validation = pesananSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      message: "Data pesanan tidak valid",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const data = validation.data;

  if (
    data.metode_pengambilan === "delivery" &&
    !data.alamat_pengiriman?.trim()
  ) {
    return res.status(400).json({
      message: "Alamat pengiriman wajib diisi",
    });
  }

  if (data.metode_pengambilan === "pickup" && data.alamat_pengiriman?.trim()) {
    return res.status(400).json({
      message: "Pickup tidak memerlukan alamat pengiriman",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    let totalProduk = 0;

    const detailItems: Array<{
      produk_id: number;
      nama_produk: string;
      jumlah: number;
      harga_satuan: number;
      subtotal: number;
      gambar: string | null;
    }> = [];

    for (const item of data.items) {
      const productResult = await client.query(
        `SELECT id, nama_produk, harga, stok, aktif, gambar
         FROM produk
         WHERE id = $1
         FOR UPDATE`,
        [item.produk_id],
      );

      if (productResult.rows.length === 0) {
        throw new Error(`Produk ID ${item.produk_id} tidak ditemukan`);
      }

      const produk = productResult.rows[0];

      if (!produk.aktif) {
        throw new Error(`${produk.nama_produk} sedang tidak tersedia`);
      }

      if (produk.stok < item.jumlah) {
        throw new Error(
          `Stok ${produk.nama_produk} tidak mencukupi. Stok tersedia: ${produk.stok}`,
        );
      }

      const harga = Number(produk.harga);
      const subtotal = harga * item.jumlah;

      totalProduk += subtotal;

      detailItems.push({
        produk_id: produk.id,
        nama_produk: produk.nama_produk,
        jumlah: item.jumlah,
        harga_satuan: harga,
        subtotal,
        gambar: produk.gambar ?? null,
      });
    }

    const ongkir =
      data.metode_pengambilan === "delivery"
        ? Number(process.env.DELIVERY_FEE || 15000)
        : 0;

    const totalHarga = totalProduk + ongkir;

    const pesananResult = await client.query(
      `INSERT INTO pesanan (
        user_id,
        nama_penerima,
        no_hp,
        metode_pengambilan,
        alamat_pengiriman,
        catatan,
        ongkir,
        total_harga
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *`,
      [
        req.user!.id,
        data.nama_penerima,
        data.no_hp,
        data.metode_pengambilan,
        data.metode_pengambilan === "delivery"
          ? data.alamat_pengiriman!.trim()
          : null,
        data.catatan || null,
        ongkir,
        totalHarga,
      ],
    );

    const pesanan = pesananResult.rows[0];

    for (const item of detailItems) {
      await client.query(
        `INSERT INTO detail_pesanan (
          pesanan_id,
          produk_id,
          nama_produk,
          jumlah,
          harga_satuan,
          subtotal
        )
        VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          pesanan.id,
          item.produk_id,
          item.nama_produk,
          item.jumlah,
          item.harga_satuan,
          item.subtotal,
        ],
      );

      await client.query(
        `UPDATE produk
         SET stok = stok - $1
         WHERE id = $2`,
        [item.jumlah, item.produk_id],
      );
    }

    await client.query("COMMIT");

    return res.status(201).json({
      message: "Pesanan berhasil dibuat",
      data: {
        ...pesanan,
        detail: detailItems,
        total_produk: totalProduk,
      },
    });
  } catch (error: any) {
    await client.query("ROLLBACK");

    console.error("Create pesanan error:", error);

    return res.status(400).json({
      message: error.message || "Gagal membuat pesanan",
    });
  } finally {
    client.release();
  }
};

// Pelanggan hanya melihat pesanan miliknya sendiri.
export const getPesananSaya = async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT p.*,
        COALESCE(
          json_agg(
            json_build_object(
              'id', d.id,
              'produk_id', d.produk_id,
              'nama_produk', d.nama_produk,
              'jumlah', d.jumlah,
              'harga_satuan', d.harga_satuan,
              'subtotal', d.subtotal,
              'gambar', pr.gambar
            )
          ) FILTER (WHERE d.id IS NOT NULL),
          '[]'
        ) AS detail
       FROM pesanan p
       LEFT JOIN detail_pesanan d ON d.pesanan_id = p.id
       LEFT JOIN produk pr ON pr.id = d.produk_id
       WHERE p.user_id = $1
       GROUP BY p.id
       ORDER BY p.tanggal_pesanan DESC`,
      [req.user!.id],
    );

    return res.status(200).json({
      message: "Riwayat pesanan berhasil diambil",
      data: result.rows,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal mengambil riwayat pesanan",
    });
  }
};

// Admin melihat seluruh pesanan.
export const getSemuaPesanan = async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT p.*,
        u.nama AS nama_pelanggan,
        u.email AS email_pelanggan,
        COALESCE(
          json_agg(
            json_build_object(
              'id', d.id,
              'produk_id', d.produk_id,
              'nama_produk', d.nama_produk,
              'jumlah', d.jumlah,
              'harga_satuan', d.harga_satuan,
              'subtotal', d.subtotal,
              'gambar', pr.gambar
            )
          ) FILTER (WHERE d.id IS NOT NULL),
          '[]'
        ) AS detail
       FROM pesanan p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN detail_pesanan d ON d.pesanan_id = p.id
       LEFT JOIN produk pr ON pr.id = d.produk_id
       GROUP BY p.id, u.nama, u.email
       ORDER BY p.tanggal_pesanan DESC`,
    );

    return res.status(200).json({
      message: "Semua pesanan berhasil diambil",
      data: result.rows,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal mengambil semua pesanan",
    });
  }
};

// Detail pesanan hanya boleh dilihat pemiliknya atau admin.
export const getPesananById = async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID pesanan tidak valid",
      });
    }

    let query = `
      SELECT p.*, u.nama AS nama_pelanggan,
        COALESCE(
          json_agg(
            json_build_object(
              'id', d.id,
              'produk_id', d.produk_id,
              'nama_produk', d.nama_produk,
              'jumlah', d.jumlah,
              'harga_satuan', d.harga_satuan,
              'subtotal', d.subtotal,
              'gambar', pr.gambar
            )
          ) FILTER (WHERE d.id IS NOT NULL),
          '[]'
        ) AS detail
      FROM pesanan p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN detail_pesanan d ON d.pesanan_id = p.id
      LEFT JOIN produk pr ON pr.id = d.produk_id
      WHERE p.id = $1
    `;

    const values: number[] = [id];

    if (req.user!.role !== "admin") {
      values.push(req.user!.id);
      query += " AND p.user_id = $2";
    }

    query += " GROUP BY p.id, u.nama";

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Pesanan tidak ditemukan",
      });
    }

    return res.status(200).json({
      message: "Detail pesanan berhasil diambil",
      data: result.rows[0],
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Gagal mengambil detail pesanan",
    });
  }
};

// Admin mengubah status pesanan.
export const updateStatusPesanan = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const validation = statusSchema.safeParse(req.body);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      message: "ID pesanan tidak valid",
    });
  }

  if (!validation.success) {
    return res.status(400).json({
      message: "Status pesanan tidak valid",
      errors: validation.error.flatten().fieldErrors,
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const orderResult = await client.query(
      "SELECT * FROM pesanan WHERE id = $1 FOR UPDATE",
      [id],
    );

    if (orderResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        message: "Pesanan tidak ditemukan",
      });
    }

    const pesanan = orderResult.rows[0];
    const statusBaru = validation.data.status;

    if (pesanan.status === "selesai" || pesanan.status === "dibatalkan") {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message:
          "Pesanan yang sudah selesai atau dibatalkan tidak dapat diubah",
      });
    }

    if (statusBaru === "diproses" && pesanan.status !== "menunggu") {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Perubahan status tidak diperbolehkan",
      });
    }

    if (statusBaru === "selesai" && pesanan.status !== "diproses") {
      await client.query("ROLLBACK");

      return res.status(400).json({
        message: "Pesanan harus diproses sebelum diselesaikan",
      });
    }

    if (statusBaru === "dibatalkan") {
      const details = await client.query(
        `SELECT produk_id, jumlah
         FROM detail_pesanan
         WHERE pesanan_id = $1`,
        [id],
      );

      for (const item of details.rows) {
        await client.query(
          `UPDATE produk
           SET stok = stok + $1
           WHERE id = $2`,
          [item.jumlah, item.produk_id],
        );
      }
    }

    const result = await client.query(
      `UPDATE pesanan
       SET status = $1
       WHERE id = $2
       RETURNING *`,
      [statusBaru, id],
    );

    await client.query("COMMIT");

    return res.status(200).json({
      message: "Status pesanan berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Update status error:", error);

    return res.status(500).json({
      message: "Gagal memperbarui status pesanan",
    });
  } finally {
    client.release();
  }
};
