import { Router } from "express";

import {
  getKategori,
  getKategoriById,
  createKategori,
  updateKategori,
  deleteKategori,
} from "../controllers/kategoriController";

import { authenticate, allowRoles } from "../middlewares/authMiddleware";

import upload from "../middlewares/uploadMiddleware";

const router = Router();

// PUBLIC
router.get("/", getKategori);
router.get("/:id", getKategoriById);

// ADMIN
router.post(
  "/",
  authenticate,
  allowRoles("admin"),
  upload.single("gambar"),
  createKategori,
);

router.put(
  "/:id",
  authenticate,
  allowRoles("admin"),
  upload.single("gambar"),
  updateKategori,
);

router.delete("/:id", authenticate, allowRoles("admin"), deleteKategori);

export default router;
