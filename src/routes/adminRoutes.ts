import { Router } from "express";

import {
  getDashboardAdmin,
  getDaftarPelanggan,
  getDetailPelanggan,
} from "../controllers/adminController";

import { authenticate, allowRoles } from "../middlewares/authMiddleware";

const router = Router();

// Semua endpoint di file ini hanya bisa diakses admin.
router.use(authenticate, allowRoles("admin"));

// Dashboard statistik
router.get("/dashboard", getDashboardAdmin);

// Daftar pelanggan
router.get("/pelanggan", getDaftarPelanggan);

// Detail pelanggan
router.get("/pelanggan/:id", getDetailPelanggan);

export default router;
