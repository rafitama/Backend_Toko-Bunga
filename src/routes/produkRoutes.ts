import { Router } from "express";
import {
  getProduk,
  getProdukAdmin,
  getProdukById,
  createProduk,
  updateProduk,
  deleteProduk,
} from "../controllers/produkController";
import { authenticate, allowRoles } from "../middlewares/authMiddleware";
import upload from "../middlewares/uploadMiddleware";

const router = Router();

router.get("/", getProduk);
router.get("/admin", authenticate, allowRoles("admin"), getProdukAdmin);
router.get("/:id", getProdukById);

router.post(
  "/",
  authenticate,
  allowRoles("admin"),
  upload.single("gambar"),
  createProduk,
);

router.put(
  "/:id",
  authenticate,
  allowRoles("admin"),
  upload.single("gambar"),
  updateProduk,
);

router.delete("/:id", authenticate, allowRoles("admin"), deleteProduk);

export default router;
