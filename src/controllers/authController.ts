import { Request, Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "../config/database";

const registerSchema = z.object({
  nama: z.string().min(3, "Nama minimal 3 karakter"),
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(8, "Password minimal 8 karakter"),
  no_hp: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

const checkEmailSchema = z.object({
  email: z.string().email("Format email tidak valid"),
});

const directResetSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password_baru: z.string().min(8, "Password minimal 8 karakter"),
});

export const register = async (req: Request, res: Response) => {
  try {
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data registrasi tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { nama, email, password, no_hp } = validation.data;
    const emailNormal = email.toLowerCase().trim();

    const existingUser = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [emailNormal],
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        message: "Email sudah terdaftar",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (nama, email, password, role, no_hp)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, nama, email, role, no_hp, foto_profil, created_at`,
      [nama, emailNormal, hashedPassword, "pelanggan", no_hp || null],
    );

    return res.status(201).json({
      message: "Registrasi berhasil",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Register error:", error);

    return res.status(500).json({
      message: "Terjadi kesalahan pada server",
    });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data login tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { email, password } = validation.data;
    const emailNormal = email.toLowerCase().trim();

    const result = await pool.query(
      `SELECT id, nama, email, password, role, no_hp, foto_profil
       FROM users
       WHERE email = $1`,
      [emailNormal],
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: "Email atau password salah",
      });
    }

    const user = result.rows[0];
    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({
        message: "Email atau password salah",
      });
    }

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
      throw new Error("JWT_SECRET belum diatur di file .env");
    }

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
      },
      jwtSecret,
      { expiresIn: "1d" },
    );

    return res.status(200).json({
      message: "Login berhasil",
      token,
      data: {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role,
        no_hp: user.no_hp,
        foto_profil: user.foto_profil,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Terjadi kesalahan pada server",
    });
  }
};

// 1. CEK APAKAH EMAIL TERDAFTAR (Pengganti Request OTP)
export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const validation = checkEmailSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Format email tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const emailNormal = validation.data.email.toLowerCase().trim();

    const userResult = await pool.query(
      `SELECT id, nama, email
       FROM users
       WHERE email = $1`,
      [emailNormal],
    );

    // Jika email tidak ditemukan, berikan respons 404 agar aplikasi tahu
    if (userResult.rows.length === 0) {
      return res.status(404).json({
        message: "Email tidak terdaftar di sistem.",
      });
    }

    return res.status(200).json({
      message: "Email terdaftar. Silakan masukkan password baru.",
    });
  } catch (error) {
    console.error("Check email error:", error);

    return res.status(500).json({
      message: "Gagal memproses permintaan",
    });
  }
};

// 2. LANGSUNG GANTI PASSWORD (Tanpa OTP)
export const resetPassword = async (req: Request, res: Response) => {
  try {
    const validation = directResetSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        message: "Data reset password tidak valid",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { email, password_baru } = validation.data;
    const emailNormal = email.toLowerCase().trim();

    const userResult = await pool.query(
      `SELECT id FROM users WHERE email = $1`,
      [emailNormal],
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        message: "Email tidak terdaftar",
      });
    }

    const user = userResult.rows[0];
    const hashedPassword = await bcrypt.hash(password_baru, 10);

    // Langsung update password baru ke tabel users
    await pool.query(
      `UPDATE users
       SET password = $1
       WHERE id = $2`,
      [hashedPassword, user.id],
    );

    return res.status(200).json({
      message: "Password berhasil diubah. Silakan login kembali.",
    });
  } catch (error) {
    console.error("Reset password error:", error);

    return res.status(500).json({
      message: "Terjadi kesalahan saat mengganti password",
    });
  }
};
