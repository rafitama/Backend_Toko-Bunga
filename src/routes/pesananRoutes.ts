import { Router } from "express";
import {
  createPesanan,
  getPesananSaya,
  getSemuaPesanan,
  getPesananById,
  updateStatusPesanan,
} from "../controllers/pesananController";
import { authenticate, allowRoles } from "../middlewares/authMiddleware";

const router = Router();

// Pelanggan
router.post("/", authenticate, allowRoles("pelanggan"), createPesanan);

router.get("/saya", authenticate, allowRoles("pelanggan"), getPesananSaya);

// Admin
router.get("/admin", authenticate, allowRoles("admin"), getSemuaPesanan);

router.patch(
  "/:id/status",
  authenticate,
  allowRoles("admin"),
  updateStatusPesanan,
);

// Detail pesanan milik sendiri atau admin
router.get("/:id", authenticate, getPesananById);

export default router;
