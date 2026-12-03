import { Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";

import pool from "../config/database";
import { AuthRequest } from "../middlewares/authMiddleware";
import uploadImage from "../utils/uploadImage";

const profileSchema = z.object({
  nama: z.string().min(3, "Nama minimal 3 karakter"),
  email: z.string().email("Format email tidak valid"),
  no_hp: z.string().nullable().optional(),
});

const changePasswordSchema = z.object({
  password_lama: z.string().min(1, "Password lama wajib diisi"),
  password_baru: z.string().min(8, "Password baru minimal 8 karakter"),
});

// GET PROFILE
export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT id, nama, email, role, no_hp, foto_profil, created_at
       FROM users
       WHERE id = $1`,
      [req.user!.id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Pengguna tidak ditemukan",
      });
    }

    return res.status(200).json({
      message: "Profil berhasil diambil",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get profile error:", error);

    return res.status(500).json({
      message: "Gagal mengambil profil",
    });
  }
};

// UPDATE PROFILE
export const updateProfile = async (req: AuthRequest, res: Response) => {
  try {
    const validation = profileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data profil tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { nama, email, no_hp } = validation.data;
    const emailNormal = email.toLowerCase().trim();

    let fotoProfil: string | null | undefined;

    if (req.file) {
      fotoProfil = await uploadImage(req.file);
    }

    const values: (string | null)[] = [nama, emailNormal, no_hp || null];

    let query = `
      UPDATE users
      SET nama = $1,
          email = $2,
          no_hp = $3
    `;

    if (fotoProfil !== undefined) {
      values.push(fotoProfil);
      query += `, foto_profil = $${values.length}`;
    }

    values.push(String(req.user!.id));

    query += `
      WHERE id = $${values.length}
      RETURNING id, nama, email, role, no_hp, foto_profil, created_at
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Pengguna tidak ditemukan",
      });
    }

    return res.status(200).json({
      message: "Profil berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (error: any) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Email sudah digunakan akun lain",
      });
    }

    console.error("Update profile error:", error);

    return res.status(500).json({
      message: "Gagal memperbarui profil",
    });
  }
};

// CHANGE PASSWORD
export const changePassword = async (req: AuthRequest, res: Response) => {
  try {
    const validation = changePasswordSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data password tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { password_lama, password_baru } = validation.data;

    if (password_lama === password_baru) {
      return res.status(400).json({
        message: "Password baru harus berbeda dari password lama",
      });
    }

    const userResult = await pool.query(
      "SELECT password FROM users WHERE id = $1",
      [req.user!.id],
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        message: "Pengguna tidak ditemukan",
      });
    }

    const passwordValid = await bcrypt.compare(
      password_lama,
      userResult.rows[0].password,
    );

    if (!passwordValid) {
      return res.status(400).json({
        message: "Password lama tidak sesuai",
      });
    }

    const hashedPassword = await bcrypt.hash(password_baru, 10);

    await pool.query(
      `UPDATE users
       SET password = $1
       WHERE id = $2`,
      [hashedPassword, req.user!.id],
    );

    return res.status(200).json({
      message: "Password berhasil diperbarui",
    });
  } catch (error) {
    console.error("Change password error:", error);

    return res.status(500).json({
      message: "Gagal mengubah password",
    });
  }
};
